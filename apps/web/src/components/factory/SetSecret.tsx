/**
 * The dialog that sets a key of a factory's Secret, or replaces it, opened from the Secrets card and from a server's row that awaits one.
 * What is typed as the value is held by the form alone: it is never read back, and it is gone once the dialog closes.
 *
 * `SetSecretForm` is the form alone, drawn from its props, for its stories. `SecretBox` is the dialog, which the removal's question
 * shares.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { SECRET_NAME } from 'objects';
import { IconButton, ModalDialog, Title } from 'ui/ds';
import { Refusal } from 'ui/parts';
import { CutFrame, Form, FormField, FormFields } from '@/components/look';
import { changeSecret, secretsQuery, type SecretChange } from '@/lib/api/secrets';
import { CUT_MODAL } from '@/lib/classes';

/** The key a person sets: which, both blank for one they name themselves, and whether it has a value now. */
export type SecretKeyAsked = { readonly name: string; readonly key: string; readonly replaces: boolean };

/** A key a person names themselves. */
export const NEW_KEY: SecretKeyAsked = { name: '', key: '', replaces: false };

/** What a name may be, said once what is typed is none. */
const nameHint = (typed: string) =>
  typed === '' || SECRET_NAME.test(typed) ? undefined : <span className="text-failure">Letters, digits, -, _ and dots.</span>;

/**
 * The form: the Secret and the key, fixed where the press named them, and the value.
 * @param props.asked Which key, and whether it is replaced.
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last one, or null.
 * @param props.onSet Called with the Secret, the key and the value.
 * @param props.onCancel Called where the person closes the dialog.
 */
export function SetSecretForm({
  asked,
  pending = false,
  error = null,
  onSet,
  onCancel,
}: {
  asked: SecretKeyAsked;
  pending?: boolean;
  error?: Error | null;
  onSet: (name: string, key: string, value: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(asked.name);
  const [key, setKey] = useState(asked.key);
  const [value, setValue] = useState('');
  const fixed = asked.name !== '';
  const held = pending || value === '' || !SECRET_NAME.test(name) || !SECRET_NAME.test(key);
  return (
    <Form
      data-set-secret
      refusal={error && <Refusal error={error} not="Not set" />}
      action={{
        label: asked.replaces ? 'Replace' : 'Set',
        onSend: () => {
          if (!held) onSet(name, key, value);
        },
        pending,
        isDisabled: held,
        onCancel,
      }}
    >
      <FormFields>
        <FormField
          label="Secret"
          name="secret"
          value={name}
          onChange={setName}
          isReadOnly={fixed}
          placeholder="github"
          hint={nameHint(name)}
        />
        <FormField label="Key" name="key" value={key} onChange={setKey} isReadOnly={fixed} placeholder="token" hint={nameHint(key)} />
        <FormField
          label="Value"
          name="value"
          type="password"
          autoComplete="new-password"
          value={value}
          onChange={setValue}
          hint="One line, never shown again. The CLI takes several."
          wide
        />
      </FormFields>
    </Form>
  );
}

/**
 * The dialog of a Secret's form or question: its title and Close over what it asks.
 * @param props.title What is asked, in a few words.
 * @param props.isOpen Whether it is open.
 * @param props.onClose Called to close it.
 * @param props.children The form or the question.
 */
export function SecretBox({
  title,
  isOpen,
  onClose,
  children,
}: {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} title={title} className={CUT_MODAL}>
      <CutFrame size={24} className="w-[560px] max-w-full">
        <div data-secret-box className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
          <div className="flex items-center justify-between gap-4">
            <Title size="medium" component="h2" className="m-0 min-w-0 break-words">
              {title}
            </Title>
            <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={onClose} className="shrink-0" />
          </div>
          {children}
        </div>
      </CutFrame>
    </ModalDialog>
  );
}

/**
 * One change of a factory's Secrets, sent from a dialog: a written one closes it before the Secrets are read again, so it shrinks into its
 * press while that is still there. The change is forgotten once it is over, the value it carried with it.
 * @param factory The factory's name.
 * @param onClose Called to close the dialog.
 */
export function useSecretChange(factory: string, onClose: () => void) {
  const queryClient = useQueryClient();
  const change = useMutation<unknown, Error, SecretChange>({
    gcTime: 0,
    mutationFn: (asked) => changeSecret(factory, asked),
    onSuccess: () => {
      onClose();
      return queryClient.invalidateQueries({ queryKey: secretsQuery(factory).queryKey });
    },
    onSettled: (_answer, error) => {
      if (error === null) change.reset();
    },
  });
  const close = () => {
    change.reset();
    onClose();
  };
  return { change, close };
}

/**
 * The dialog that sets one key. Its form is drawn anew for each opening, so it never holds a value typed before.
 * @param props.factory The factory's name.
 * @param props.asked Which key, kept while the dialog closes, so what shrinks back is what was open.
 * @param props.isOpen Whether it is open.
 * @param props.onClose Called to close it, after a write too.
 */
export function SetSecret({
  factory,
  asked,
  isOpen,
  onClose,
}: {
  factory: string;
  asked: SecretKeyAsked;
  isOpen: boolean;
  onClose: () => void;
}) {
  const { change, close } = useSecretChange(factory, onClose);
  const title = asked.name === '' ? 'Set a secret' : `${asked.replaces ? 'Replace' : 'Set'} ${asked.name}/${asked.key}`;
  return (
    <SecretBox title={title} isOpen={isOpen} onClose={close}>
      {isOpen && (
        <SetSecretForm
          asked={asked}
          pending={change.isPending}
          error={change.error}
          onSet={(name, key, value) => change.mutate({ kind: 'set', name, key, value })}
          onCancel={close}
        />
      )}
    </SecretBox>
  );
}
