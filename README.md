# Fastest Phone Normalizer

![Node 22](https://img.shields.io/badge/node-22-green)
![make.fun entry](https://img.shields.io/badge/make.fun-entry-blue)
![License MIT](https://img.shields.io/badge/license-MIT-lightgrey)

A single-file Node 22 program (`main.ts`) that normalizes phone numbers to
E.164 format as fast as possible.

It reads the only file in `/input` (`<id>.in`), processes one phone number
per line — handling extension tails (`x`, `ext`, `ext.`, `extension`, `#`),
noise characters, `+` / `00` / `011` international prefixes, North American
10-digit numbers, a fixed calling-code table with trunk-`0` dropping and
national-length validation (including Italy's leading zero) — and writes one
answer per line (`+<digits>` or `INVALID`) to `/output/<id>.out`.

The implementation is a single pass over the raw input buffer with
precomputed calling-code lookup tables and direct output-buffer writes: no
regex, no per-line string allocations.

Bounty: https://make.fun/c/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984
