# A closeout view's parts

<!-- Generated from the catalog by `node packages/agent-orchestrator/test/view-catalog.ts`. Do not edit by hand: change the catalog, then run the command. -->

These are the parts a view is drawn with. A prop may be written as a value, or bound to a field of the output with `{ "$state": "/output/<field>" }`.

## Stack

Its children in a column. It holds other nodes, as its children.

It takes no props.

## Group

Its children in a column, under a title. It holds other nodes, as its children.

| Prop | Takes | Required |
| --- | --- | --- |
| `title` | string | yes |

## Prose

A text, read as markdown. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `text` | string | yes |

## Tag

A word as a tag. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `word` | string | yes |

## Figure

A number, alone. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `value` | string | yes |

## YesNo

A yes or a no, and what it means. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `value` | boolean | yes |
| `note` | any | yes |

## List

A list, a line each. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `items` | list of any | yes |

## Count

How many items a list holds, with the word for one and for more. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `items` | list of any | yes |
| `one` | string | yes |
| `many` | string | yes |

## First

The first few items of a list, under a title, with how many there are in all. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `title` | string | yes |
| `items` | list of any | yes |
| `most` | integer | yes |

## Items

A list of objects beside the one picked, read whole: `name` lists the keys that name an item, and `tag` is the key of its tag, or null. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `items` | list of object | yes |
| `name` | list of string | yes |
| `tag` | any | yes |

## Table

A table of objects, a column for each key. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `rows` | list of any | yes |

## Rows

Each key of an object and its value. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `value` | object | yes |

## Link

A link out. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `href` | string | yes |

## CopyId

An id a person copies. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `id` | string | yes |

## Parts

The parts a step cut its work into, in order. It holds no other node. Nemia alone draws it: place its field by name, `field:<name>`, and write no node of it.

| Prop | Takes | Required |
| --- | --- | --- |
| `parts` | list of object | yes |

## Changes

The changes a step lists, as its gate judged them. It holds no other node. Nemia alone draws it: place its field by name, `field:<name>`, and write no node of it.

| Prop | Takes | Required |
| --- | --- | --- |
| `items` | list of object or null | yes |

## Questions

The questions a step asks, each with its options. It holds no other node. Nemia alone draws it: place its field by name, `field:<name>`, and write no node of it.

| Prop | Takes | Required |
| --- | --- | --- |
| `field` | string | yes |

## Budgets

The budgets a step proposes for the steps after it. It holds no other node. Nemia alone draws it: place its field by name, `field:<name>`, and write no node of it.

It takes no props.

## Asks

What a step asks a person for around its gate. It holds no other node. Nemia alone draws it: place its field by name, `field:<name>`, and write no node of it.

| Prop | Takes | Required |
| --- | --- | --- |
| `field` | string | yes |

## Files

The files the step handed on, under a title, one at a time in a frame. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `title` | string | yes |

## ChangedFiles

The changed files a gate asks a yes for. In a gate's view alone. It holds no other node.

It takes no props.

## Json

A value as the JSON it came as. It holds no other node.

| Prop | Takes | Required |
| --- | --- | --- |
| `value` | any | yes |
