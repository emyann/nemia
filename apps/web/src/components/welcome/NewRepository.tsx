import { useState } from 'react';
import { Form, FormField } from '@/components/look';
import { Body } from 'ui/ds';

/**
 * The new way's panel: a name, and an empty repository made for it in Nemia's store, `onMake` handed the name. `pending` while it is
 * made; `refused` the api's words on a name or a make refused.
 */
export function NewRepository({
  onMake,
  pending = false,
  refused,
}: {
  onMake: (name: string) => void;
  pending?: boolean;
  refused?: string | undefined;
}) {
  const [name, setName] = useState('');
  const ready = /\S/.test(name);
  return (
    <Form
      data-new-repository
      refusal={
        refused !== undefined && (
          <Body component="p" size="small" role="alert" data-volume-refused className="m-0 break-words text-failure">
            {refused}
          </Body>
        )
      }
      action={{
        label: 'Make',
        onSend: () => {
          if (ready) onMake(name.trim());
        },
        pending,
        isDisabled: !ready,
      }}
    >
      <FormField
        label="Name"
        placeholder="my-app"
        hint="Lowercase letters, digits, ., - and _."
        value={name}
        onChange={setName}
        isDisabled={pending}
      />
    </Form>
  );
}
