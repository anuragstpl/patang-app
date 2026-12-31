# Patang: Kite Fight

A kite-fighting game for Android and iOS. You fly a patang over old-city rooftops: drag
anywhere and your kite darts after your finger. Rival flyers on the roofs around you fly
their own kites and come for yours. When two strings cross it's a pench: saw your kite back
and forth, and whoever pulls harder with the sharper string cuts the other loose.

Every sky has its rivals, wind and time of day (morning to lantern night) and three stars to
win. There's a Festival Sky every day that pays double coins and keeps a streak. Coins buy
a sharper string, a quicker kite, spare kites, and twelve kite designs to collect.

The skies, rivals, scoring, streaks, coins and unlocks come from the Rust core; the flying,
the strings and the cutting are drawn in 3D.

Free, with ads from Google AdMob: a banner on menu screens only (never during a round), an
optional video to double a round's coins or to fly a new kite after yours is cut, and an
occasional full-screen ad between rounds (never in the first three, at most every third).

Built with [Tauri 2](https://tauri.app): a Rust core shared by Android and iOS, and a
TypeScript interface drawn in 3D with [three.js](https://threejs.org).

## Layout

| Path | What |
| --- | --- |
| `crates/patang-core` | Skies (rivals, wind, time of day), the daily Festival Sky and streaks, scoring, stars, coins, upgrades, the kite collection, progress (with tests) |
| `src-tauri` | One `core` command into the Rust rules, and the progress file |
| `src/sky.ts` | The 3D sky: rooftops, clouds, far festival kites, lanterns at night; kites, strings, rival tactics, the pench |
| `src/kites.ts` | Kite designs (painted patterns) and the 3D paper kite |
| `src/screens.ts` | Title, a round, results, kites, upgrades, skies, settings |
| `src/kit` | Shared game kit: ads (banner, rewarded, interstitial pacing), sound, screens, loop |
| `plugins/mobilekit` | Native side (Kotlin/Swift): AdMob, safe-area insets, system bars, rating prompt |
| `scripts/smoke` | Emulator smoke test and store screenshot run |

## Build

```sh
npm ci
cargo test --manifest-path crates/patang-core/Cargo.toml
npm run tauri android build -- --debug --apk --target aarch64
```

## Privacy

See [PRIVACY.md](PRIVACY.md). No account, no permissions; progress stays on the phone.
