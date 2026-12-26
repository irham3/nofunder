# Design references

Viewed on 20 December 2026. These were looked at after the current layout was built, so they serve as a check on it, not as its starting point. Only principles are taken: no layout, asset, copy or brand is reused.

| Reference | What we take | What we do differently |
| --- | --- | --- |
| [Tailscale, "How Tailscale works"](https://tailscale.com/blog/how-tailscale-works) | A network idea is explained with a simple node-and-line diagram, introduced by plain text | Three nodes and one box, drawn as the reader scrolls, in a dark palette of our own, with no device icons |
| [Mullvad VPN home page](https://mullvad.net/en) | A privacy product states its position in one short, large sentence and shows the thing itself | No app mock-up or map. The first screen compares the two funding paths, and the rehearsal stands in for a product shot |
| [Dribbble search, "crypto protocol"](https://dribbble.com/search/crypto-protocol) (the dashboard shot by Dima B) | Dense rows on a near-black ground stay readable with a single accent | One amber accent instead of green, no card chrome, rows only for real planner output |
| [Aztec home page](https://aztec.network) | A full-bleed field behind the headline that stands for "cannot be seen" | No blur, gradient or serif: flat rows and one ruled block that draw the actual route |
| [Railway home page](https://railway.com) | The background scene stays low in contrast where the text sits | Our scene is live and explains the product, with its bright part kept to the right of the headline |

The last two were studied before the hero background was drawn.

Second round, before the current hero:

| Reference | What we take | What we do differently |
| --- | --- | --- |
| [Family](https://family.co) | Tangible objects around the headline make an abstract product feel physical | Our objects are the product's own parts, in 3D, and they respond to a switch |
| [Phantom](https://phantom.com) and [Zama](https://www.zama.org) | A hero can be one bold field of colour instead of another dark page | A flat amber field with black type, no gradient, no decorative icons |
| [Stripe](https://stripe.com) | Large, tight headline sharing the first screen with a moving form | The form here is a diagram with a cause and an effect |

Third round, 23 December 2026, for the roadside station preview. All were opened and looked at before any CSS was written. The preview was approved and is now the site.

| Reference | What we take | What we do differently |
| --- | --- | --- |
| [Dribbble search, "low poly gas station 3d"](https://dribbble.com/search/low-poly-gas-station-3d) (the amber scene by Werner Pienaar) | One flat amber field makes a small 3D station readable at a glance | The station works: hoses run, cars leave, and the visitor picks which hose to follow |
| [Dribbble search, "gas station illustration"](https://dribbble.com/search/gas-station-illustration) (the canopy model by Piccopoly) | A thick rounded canopy with the name on its edge | Our own shapes and colours, with a pump in front because the pump is the point |
| [Behance search, "retro gas station 3d"](https://www.behance.net/search/projects/retro%20gas%20station%203d) ("Isometric old gas station" and "vintage 50s gas pump") | Barrels, tyres and a globe on the pump give scale and period | No rust, no fuel brands, no "Gas" lettering |

Fourth round, 26 December 2026, for the station at dusk, which replaced the roadside station. All were opened at 1280x800 before any CSS was written.

| Reference | What we take | What we do differently |
| --- | --- | --- |
| [T3 Code](https://t3.codes/) | A large, tight headline on the left with the product itself as the picture | No tilted windows, no badge, a lit scene instead of a black void |
| [Better Stack](https://betterstack.com/) | One lit scene across the first screen with a framed strip of real content on it | The strip stands on the roof of the station, and each column is over the car it describes |
| [Polestar](https://www.polestar.com/global) and [Rivian](https://rivian.com/) | Cars in low light on wet asphalt, seen from near eye level | Plain cars without badges, with hoses that show who pays |
| [Warp](https://www.warp.dev/) | A working grid as the main figure, with sober labels | A short headline in a wide sans, and mono only for amounts, times and code |

## What each object stands for

Cars are wallets everywhere on the site. Hoses are payments. Orange means gas paid by Nofunder, and white means money you send yourself.

| Object | Stands for | What its movement means |
| --- | --- | --- |
| White car outside the roof, "Your main wallet" | Your main wallet | It does not move. Only what is paid from it changes |
| Three cars under the roof | New wallets A, B and C, with 0.002 BNB each | They stay parked |
| White hose | A public payment from your main wallet | It plugs into whoever you paid: the three wallets, or the tank |
| Closed tank, "Your private balance" | The agent's confidential balance on NEAR Intents | At night, the level in its sight glass falls with each drop |
| Pumps with orange hoses | The keeper making a withdrawal | The hose turns orange and the pump shows .0020 when it has paid |
| Light running along a hose | You, tracing one payment | It runs back to the payer. If that is the route, the trail ends there |
| Table on the roof | The public record on BNB Chain | It changes with the payer |
| BNB Chain logo on the pumps, NEAR Intents logo on the tank | The chain the wallets are on, and who holds the balance | They stay still |
| Shop, houses, lamps | Nothing: setting | They stay still |

The pictures are Cycles renders of one Blender scene. [art/station.py](../art/station.py) builds it, and [art/CREDITS.md](../art/CREDITS.md) lists the scans and models. The first screen and the night share one light: dark trees around the station, a warm lit roof and a wet floor that mirrors both. Motion only answers the visitor: switching the payer sweeps from one picture to the other, following the money runs one light along a hose, and the night plays once in under five seconds.

## Cold reads

These were done on the roadside station, not yet on the current page. A reader who knew nothing about the project saw only the first screen, on desktop and phone, and then again with the headline and intro covered.

| Round | With text | Headline covered | What was wrong, and what we did |
| --- | --- | --- | --- |
| 1 | Product and user right | Product and user right | The buttons "You send it" and "Nofunder sends it" read like they move money. Nobody could tell whose the "Private balance" was, or where the last 0.004 BNB went. Its label hid car C. "0 of 3" was below the fold on a phone. "Try a day" and "Keeper app" meant nothing. All changed |
| 2 | Product and user right | Product and user right | The buttons still read as actions to one reader, and 0.0003 BNB was unexplained. Now "Paid by your wallet", "Paid by Nofunder" and "left after fees" |

Both readers still asked who holds the money and whether amounts and times can link the wallets. Those are fair questions, so the panel says amounts and times stay public and links to the limits.
