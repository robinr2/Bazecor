# Per-key Superkey timing

This fork lets you set the **minimum prior interval** and the **minimum hold
time** for one Superkey at a time. In stock Bazecor both values are global, in
Preferences, so two keys that need different timings cannot both work.

It needs a companion: **[Kaleidoscope-Dygma with per-key timing](https://github.com/robinr2/Kaleidoscope-Dygma/tree/per-key-timing)**.
Stock firmware never reads the value, so without that firmware the sliders do
nothing.

## Why stock Bazecor is not enough

Firmware 2.2 and later stores six values per Superkey in `superkeys.map`: five
actions and a terminator. Stock firmware writes a zero into the sixth slot and
never reads it. The patched firmware reads it as a packed pair, the high byte a
minimum prior interval and the low byte a minimum hold time.

`parseSuperkeysRaw()` used that zero as the **separator** between Superkeys. With
a timing value in the slot the separator is gone, so the parser merges two
Superkeys and shifts every following index.

Measured against a real map with an override on Superkey 8:

    8: [44, 224, 1, 1, 1, 29694, 300, 227, 1, 1, 1]

Thirteen Superkeys became twelve. Reading is only wrong on screen. **Saving in
that state writes the merged list back and destroys a Superkey.** That is why
this is a fix, not a feature.

## What changed

| File | Change |
|---|---|
| `api/parsers/superkeys.ts` | a `fixedStride` mode walks the map in groups of six and keeps the sixth slot, plus `packSuperkeyTiming` and `unpackSuperkeyTiming` |
| `api/parsers/superkeys.test.ts` | 14 tests: the packing, a read and write round trip, and the older format |
| `renderer/types/superkeys.ts` | `minPrior` and `minHold` on `SuperkeysType` |
| `renderer/utils/capabilities.ts` | `isSk20()`, the firmware capability flag |
| `renderer/modules/Superkeys/SuperkeyTiming.tsx` | two sliders for the selected Superkey |
| `renderer/views/SuperkeysEditor.tsx` | renders the card, `updateTiming` handler |
| `renderer/views/MacroEditor.tsx` | passes the flag on read and on write |
| `renderer/views/LayoutEditor.tsx` | passes the flag on read |

The old code path is untouched. Without the flag the parser and the serializer
behave exactly as before, which keeps older firmware working.

`store.get("capabilities.sk20")` is set on connect in `App.tsx`. It is true for a
Defy on firmware 2.2.0 or later. The stride of six exists only in that firmware
generation, so the flag decides which parser runs. The parser itself stays pure
and takes the flag as an argument.

## The card

The Superkeys editor gets a card below the action boxes, with two sliders for the
selected Superkey. A slider at zero means that the global value from Preferences
stays in use, so an untouched Superkey behaves as before.

The card names the Superkey it belongs to:

    Timing of Superkey 8: tap SPACE, hold Control

That matters. The editor opens on Superkey 0, and Superkeys often carry no name.
Several can look alike in the action boxes, for example Ctrl+Space with a layer
shift next to plain Space with Control. Reading "global" on the wrong entry looks
like a lost setting.

## Which value to change

The two values do different things.

**Minimum prior interval** is the gap to the previous keypress that is needed
before the hold action is allowed at all. If the key is pressed sooner than this
after another key, the firmware sends the tap action immediately. Lower it if a
modifier is unreachable in the middle of a word. Raise it if unwanted modifiers
appear during fast typing.

**Minimum hold time** is the shortest hold that can win against a following key.
Lower it if a deliberate hold produces the tap action instead.

A worked example. A Backspace and Shift key that produced Backspace when Shift
was wanted needed 40 and 50. A Space and Control key on the same keyboard works
well with 115 and 254 and gets worse at the lower pair. Exactly the case that
global values cannot serve.

## Safe on stock firmware

Stock firmware writes a zero into the sixth slot and never reads it. This fork
writes a zero there too when no timing is set, so running it against stock
firmware changes nothing.

## Build

    yarn install
    yarn make-lin

Two native modules may need help on a non-Nix Linux host.

`node-hid` needs the `libusb` and `libudev` headers, from `libusb-1.0-0-dev` and
`libudev-dev` or the equivalent for your distribution.

`usb` needs C++17. Its copy of `node-addon-api` does not compile with the default
standard of a recent system compiler. This is unrelated to this fork and happens
with unmodified Bazecor as well. `usb` is imported by
`src/main/setup/configureUSB.ts` in the main process, so a failed build breaks
the application. Export `CXXFLAGS=-std=gnu++17` before building.

## Tests

    npx vitest run --reporter=basic --no-coverage api/parsers/superkeys
    npx tsc --noEmit --skipLibCheck

## Setting a value without the interface

The firmware fork ships two Python tools that talk to the keyboard over the Focus
protocol, with a dry run by default. Useful for scripting and for putting an
override back after Bazecor cleared it.

## What clears a per-key value

Saving in the Superkeys editor or in the Macro editor of **stock** Bazecor writes
the terminator back into the sixth slot and clears the override. This fork keeps
it. An official firmware update leaves the value in place but stops reading it.

## License

GPL-3.0, unchanged from upstream. See `COPYING`.
