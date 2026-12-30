import { program } from '@nemia/sdk';

const teller = program({
  name: 'teller',
  description: 'Posts each failed run to a channel.',
  settings: { webhook: 'string' },
});

teller.on('RunFailed', { workflow: 'build' }, async ({ event, factory, settings }) => {
  const sent = await fetch(settings.webhook, {
    method: 'POST',
    body: JSON.stringify({ text: `${event.run} failed in ${factory}` }),
  });
  if (!sent.ok) throw new Error(`the channel answered ${sent.status}`);
});

export default teller;
