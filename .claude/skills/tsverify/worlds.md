# Writing a world

> **Experimental.** Worlds written blind, by someone who does not already know the bug, are not yet shown to find one. A
> clean search is no proof. And the functions and types on this page may change in any release.

You have one sentence about what must hold between actors, or after a crash, and the code that should keep it. This page
goes from there to a **world**: a test that runs the real code in the orders its actors' steps can take, or killed before
each of its writes, and asks each time whether the sentence still holds.

What the searches are, their limits and what they do not see is in `node_modules/@emyann/tsverify/docs/`: `lifecycle.md`
(orders), `lifecycle-effect.md` (orders of Effect programs), `kills.md` (kills). Read the one you use. Where that folder
has no such page, the installed release is too old to have the search: report that, and do not write a search by hand.

## Which search

| What could break the sentence | Search | From |
| --- | --- | --- |
| Another actor steps in between two steps of one | `exploreOrders` | `@emyann/tsverify/lifecycle` |
| The same, where the code is Effect | `exploreEffects` | `@emyann/tsverify/lifecycle/effect` |
| The process dies between two writes | `exploreKills` | `@emyann/tsverify/lifecycle` |

- A sentence both can break gets one world for each. Report that the two together, a kill while another actor goes on,
  were not searched.
- A sentence about what happens in the end ("is eventually paid") is for none of them. Nor are two processes that step in
  between each other's synchronous calls, two `readFileSync` say. Report it, and check it another way.

## From the sentence to a world

1. **Find the actors.** Name the state the sentence speaks of, and search the code for every place that writes it. Each
   writer that can be under way while another is, is an actor. Two calls of one function are two actors.
2. **Run the real functions**, never a copy. Wrap by `through` what the actors share, the store or the client they call,
   and everything else they wait at, even where one actor alone uses it. Never wrap the code under test: what happens
   inside a wrapped call is one step.
3. **Turn the sentence round into the invariant.** It reads the state at the end, or how each actor ended, and returns the
   violation in words with the values it saw, or null. It is asked only once every actor is over: where the sentence
   forbids something that can come and go, have the stand-in note it when it happens.
4. **Build everything afresh in the setup**, with fixed clocks and fixed random numbers: the setup is called again for
   every order and every kill.

## What the sentence does not say

You have to find these three. The first two are usually in the project's own test helpers, so read the tests of the
functions first, and borrow from them.

- **The scenario**: the state from which every actor gets past its first check. If one refuses at once, they never meet,
  and the search is clean for nothing.
- **What the world must settle by hand**: a job somebody has to finish, an answer somebody has to give. With nobody to
  give it, an actor waits for ever, or ends before the part you want to check.
- **The single calls that are many writes**: a recursive removal or copy, a file overwritten in place. `exploreKills` cuts
  between the writes of those of `node:fs`. A command it runs is one write, never cut inside. In the searches of orders,
  a wrapped call is one step.

## The rule: a stand-in waits where production waits

**Every call that production waits at is wrapped, and answers with a promise in the world.** A stand-in that answers at once
takes away the place where another actor could step in, and so does a wait that is not wrapped. The bug is still in the
code, and the verdict can still be `explored`. Nothing in the report warns of it, and test helpers often answer at once. So
check the rule in every world, before you believe a clean search:

1. List the waits from the code under test, not from what you wrapped. Go through every `await` and `yield*` each actor
   reaches, and read what production does there: a request, a query, a file read by a promise, a timer or a lock is a
   wait. Wrap each one, shared or not. One you cannot hand a stand-in for, a bare `fetch` say, goes in your report: the
   orders around it may be untried.
2. Have the invariant return any words, `"look"` say, for one search: it stops at its first order and prints the steps.
3. Each call of your list that waits and that an actor makes has a step that `goes on from` it. If it only stands among
   the `calls` of a step, it answered at once: make the stand-in `async`, or `Effect.promise(async () => …)`, and look again.
   If it is nowhere in the steps, it is not wrapped, or the actor did not reach it.

Here is the rule broken. The sentence is "an order is never both shipped and refunded":

<!-- file: src/orders.ts -->
```ts
export type Status = "unpaid" | "paid" | "shipped" | "cancelled"
export interface Orders {
  readonly status: (id: string) => Status
  readonly mark: (id: string, status: Status) => void
}
export interface Carrier {
  readonly collect: (id: string) => void | Promise<void>
}
export interface Bank {
  readonly refund: (id: string) => Promise<void>
}

export const ship = async (orders: Orders, carrier: Carrier, id: string): Promise<boolean> => {
  if (orders.status(id) !== "paid") return false
  await carrier.collect(id)
  orders.mark(id, "shipped")
  return true
}

export const cancel = async (orders: Orders, bank: Bank, id: string): Promise<boolean> => {
  if (orders.status(id) !== "paid") return false
  orders.mark(id, "cancelled")
  await bank.refund(id)
  return true
}
```

<!-- file: test/stand-ins.ts -->
```ts
import type { Bank, Carrier, Orders, Status } from "../src/orders.ts"

export const memoryOrders = (rows: Map<string, Status>): Orders => ({
  status: (id) => rows.get(id) ?? "unpaid",
  mark: (id, status) => void rows.set(id, status),
})
export const carrier: Carrier = { collect: () => {} }
export const bank: Bank = { refund: async () => {} }
```

<!-- file: test/orders.test.ts -->
```ts
import { test } from "node:test"
import { exploreOrders } from "@emyann/tsverify/lifecycle"
import { cancel, ship } from "../src/orders.ts"
import { bank, carrier, memoryOrders } from "./stand-ins.ts"

test("an order is never both shipped and refunded", async () => {
  await exploreOrders(({ through }) => {
    // The scenario: the order is paid. On an unpaid one both actors refuse, and never meet.
    const orders = through("orders", memoryOrders(new Map([["o1", "paid"]])))
    const courier = through("carrier", carrier)
    const refunds = through("bank", bank)
    return {
      actors: {
        warehouse: () => ship(orders, courier, "o1"),
        customer: () => cancel(orders, refunds, "o1"),
      },
      invariant: (ended) => {
        // An actor that failed did not do its part: the world is wrong, and says so.
        for (const actor of ["warehouse", "customer"] as const)
          if (!ended(actor).ok) return `${actor} failed: ${String(ended(actor).error)}`
        return ended("warehouse").value === true && ended("customer").value === true ? "o1 was shipped and refunded" : null
      },
    }
  })
})
```

The carrier stand-in answers at once. The bug is there, and the search does not see it:

<!-- shows -->
```text
$ node test/orders.test.ts
explored: no order tried breaks the invariant, which is no proof that none does
  tried: 3 orders, 2 with no forced switch, 1 with 1 forced switch; 8 steps (3 ms)
```

In production, `collect` is a request. With a stand-in that waits as it does:

<!-- file: test/stand-ins.ts -->
```ts
import type { Bank, Carrier, Orders, Status } from "../src/orders.ts"

export const memoryOrders = (rows: Map<string, Status>): Orders => ({
  status: (id) => rows.get(id) ?? "unpaid",
  mark: (id, status) => void rows.set(id, status),
})
export const carrier: Carrier = { collect: async () => {} }
export const bank: Bank = { refund: async () => {} }
```

<!-- shows, exits 1 -->
```text
$ node test/orders.test.ts
NotExplored: broken, with 1 forced switch: o1 was shipped and refunded
  1. warehouse starts, calls orders.status, carrier.collect  (customer could go)
  2. customer starts, calls orders.status, orders.mark, bank.refund  (forced; warehouse could go)
  3. customer goes on from bank.refund  (warehouse could go)
  4. warehouse goes on from carrier.collect, calls orders.mark
```

Step 4 `goes on from carrier.collect`. In the first world no step did.

## See it break before you trust it

A world that has never been `broken` has shown nothing yet.

- **Have it break on the bug.** Run it on the code before the fix, or plant the bug: see `broken` with the order you
  expect, then restore the code.
- **See that the actors meet.** With the invariant that returns `"look"`, the actor listed first in `actors` goes first.
  List each one first in turn, and see that it makes the write the sentence is about.
- **Name an actor that failed.** One that throws does not fail the search by itself. Have the invariant say so, as above,
  unless failing is a right answer there.

## With Effect

`exploreEffects` needs `effect` `^4.1.2` in the project. The sentence is "a coupon is never spent more often than it was
given out":

<!-- file: src/coupons.ts -->
```ts
import { Context, Effect } from "effect"

export class Coupons extends Context.Service<
  Coupons,
  {
    readonly left: (code: string) => Effect.Effect<number>
    readonly spend: (code: string) => Effect.Effect<void>
  }
>()("Coupons") {}

export class Prices extends Context.Service<Prices, { readonly of: (item: string) => Effect.Effect<number> }>()("Prices") {}

/** What `item` costs with the coupon, or undefined where none is left. */
export const redeem = Effect.fnUntraced(function* (code: string, item: string) {
  const coupons = yield* Coupons
  const prices = yield* Prices
  if ((yield* coupons.left(code)) === 0) return undefined
  const price = yield* prices.of(item)
  yield* coupons.spend(code)
  return price / 2
})
```

<!-- file: test/coupons.test.ts -->
```ts
import { test } from "node:test"
import { exploreEffects } from "@emyann/tsverify/lifecycle/effect"
import { Effect, Layer } from "effect"
import { Coupons, Prices, redeem } from "../src/coupons.ts"

const live = (left: Map<string, number>) =>
  Layer.mergeAll(
    Layer.succeed(Coupons, {
      left: (code) => Effect.sync(() => left.get(code) ?? 0),
      spend: (code) => Effect.sync(() => void left.set(code, (left.get(code) ?? 0) - 1)),
    }),
    // In production this is a request, so here it answers with a promise.
    Layer.succeed(Prices, { of: () => Effect.promise(async () => 10) }),
  )

test("a coupon is never spent more often than it was given out", async () => {
  await exploreEffects(({ through, budgeted }) => {
    // The scenario: one coupon left, and two customers who hold its code.
    const left = new Map([["HALF", 1]])
    const layer = live(left)
    const customer = (item: string) => () =>
      Effect.runPromise(
        budgeted(
          redeem("HALF", item).pipe(
            Effect.updateService(Coupons, (coupons) => through("coupons", coupons)),
            Effect.updateService(Prices, (prices) => through("prices", prices)),
            Effect.provide(layer),
          ),
        ),
      )
    return {
      actors: { ada: customer("tea"), bob: customer("jam") },
      invariant: () => (left.get("HALF")! < 0 ? `HALF was spent ${1 - left.get("HALF")!} times and given out once` : null),
    }
  })
})
```

<!-- shows, exits 1 -->
```text
$ node test/coupons.test.ts
NotSwept: broken, with 1 forced switch: HALF was spent 2 times and given out once
  1. ada starts, calls coupons.left, prices.of  (bob could go)
  2. bob starts, calls coupons.left, prices.of  (forced; ada could go)
  3. bob goes on from prices.of, calls coupons.spend  (ada could go)
  4. ada goes on from prices.of, calls coupons.spend
  budgets: broken at 256; not tried: 64, 16, 4 (operations before a fiber gives way)
```

- **The whole program of an actor goes through `budgeted`**, its layers inside.
- **Wrap a service that comes from a layer** by `Effect.updateService`, as here. A layer that took the service earlier keeps
  the real one, and its calls are not seen.
- **Use a test clock** in place of real sleeps.
- **A fiber also gives way by itself**, every 2,048 operations. The search moves that place by trying smaller budgets.
  `budgets: [2048]` tells whether a finding needs it moved: one found there needs only a wait your code has.
- **Check the rule above at `budgets: [2048]`**, so that a step which `goes on from` a call is a wait of the stand-in, and
  not a yield that fell there.
- **For `exploreKills`**, give it a synchronous program by `Effect.runSync`: a program that answers a promise is refused.

**Without this entry.** Plain async code, or any library whose services answer promises, uses `exploreOrders` and needs
nothing else. `exploreOrders` does not see a method that returns an Effect: a world with only those ends `empty`. An Effect
project that cannot load the entry can wrap the client below its services, the one that answers promises, and run each
actor by `Effect.runPromise`. Report then that the fiber's own yield was not searched.

## A kill

The sentence is "an invoice once issued is never written over":

<!-- file: src/invoices.ts -->
```ts
import { readFileSync, writeFileSync } from "node:fs"

export const issue = (folder: string, text: string): number => {
  const number = Number(readFileSync(`${folder}/last`, "utf8")) + 1
  writeFileSync(`${folder}/last`, String(number))
  writeFileSync(`${folder}/${number}.txt`, text)
  return number
}
```

<!-- file: test/invoices.test.ts -->
```ts
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { test } from "node:test"
import { exploreKills } from "@emyann/tsverify/lifecycle"
import { issue } from "../src/invoices.ts"

test("an invoice once issued is never written over, wherever issuing the next is killed", async () => {
  await exploreKills(() => {
    const folder = mkdtempSync(`${tmpdir()}/invoices-`)
    // The scenario: an invoice is there to lose.
    writeFileSync(`${folder}/last`, "1")
    writeFileSync(`${folder}/1.txt`, "for ada")
    return {
      program: () => issue(folder, "for bob"),
      // Nothing repairs the folder here: what runs after a restart is the next invoice.
      recovery: () => issue(folder, "for cem"),
      invariant: () => {
        const first = readFileSync(`${folder}/1.txt`, "utf8")
        return first === "for ada" ? null : `invoice 1 is now ${JSON.stringify(first)}`
      },
      close: () => rmSync(folder, { recursive: true }),
    }
  })
})
```

<!-- shows, exits 1 -->
```text
$ node test/invoices.test.ts
NotExplored: broken, the program killed before its write 2, writeFile last: invoice 1 is now "for cem"
  The writes made before the kill:
  1. open last
```

- **The setup leaves something there to lose.** On an empty folder this world would check nothing.
- **The recovery is what really runs after a restart**: a repair where the project has one, else the program's next
  ordinary call, as here. Do not write one for the test.
- **The program is synchronous.** One that writes by promises is refused: report that its kills were not searched.
- **A database's writes are not seen**, `node:sqlite` among them: no kill comes before, between or after them, and with a
  file written beside them the verdict can still be `explored`. Where the sentence rests on such writes, this search does
  not check it. Report that.
- **The recovery reads its state again from disk.** Memory outlives a kill in this search, and would not in production.

## Reading the verdict

Only `explored` passes. Every other verdict fails the test, with the report as its message.

| Verdict | What to do |
| --- | --- |
| `explored` | No order or kill tried breaks the sentence. That is no proof: check the world as above, then [report what was tried](#what-to-report). |
| `broken` | Follow the trace against the code before you change anything (below). |
| `cut-short` | A limit ran out first. Make the world smaller, or raise the limit it names. If it names `steps`, look for a loop that never ends. |
| `empty` | Nothing was checked, and the report says why: one actor, nothing wrapped, only calls that answer at once, or no write seen. Fix the world. |
| `stuck` | Orders only. No actor can go on: a deadlock in the code, or something the world had to settle by hand. |
| `unrepeatable` | The world is not the same each time: fix its clock, its random numbers or its shared state. For orders, set `patience` above the slowest call too. |

On `broken`, there are three cases:

- **The order can happen in production.** The code is wrong: fix it. Never loosen the invariant, lower a limit or drop an
  actor so that it passes.
- **The world allowed what production cannot.** Fix the world, and say in your report what it allowed.
- **The order is real, and not the bug you were sent for.** Report it.

A kill search can also be `broken` because the recovery threw, or with nothing cut. With nothing cut, the program or the
world is wrong without any kill.

## What to report

After `explored`, write the word itself, never "proved" or "no race". Then:

- the sentence, the actors and the scenario;
- the orders tried and the forced switches allowed, or the kills tried;
- for Effect, the budgets, and those at which no actor could step in;
- every call on the `taken to wait` line that takes no lock. First raise `patience` above it and search again: orders around
  a slow call go untried;
- for kills, that you compared the writes seen with the program. The report lists the first 20, and `verdict.tried.writes`
  holds them all;
- that each wait of the code is wrapped and waits in the world too, and how you saw it;
- whether you saw the world `broken`, and on what;
- what the world leaves out: actors, calls not wrapped, what a wrapped call does inside;
- that the search is experimental.

**A world is a test.** Keep it beside the project's others, by the project's own rules, and raise the runner's time limit
for it: a search may take a minute by default, and one of Effect programs a minute for each of its four budgets.
