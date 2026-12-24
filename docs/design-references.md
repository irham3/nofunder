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

## What each object stands for

Cars are wallets everywhere on the site. Hoses and pipes are payments. An object that stands for nothing stays still and out of the way.

| Object | Stands for | What its movement means |
| --- | --- | --- |
| Red car, "Your wallet" | Your main wallet | It does not move. Only what is paid from it changes |
| Cars A, B and C | New wallets, with 0.002 BNB each | They stay parked. In the rehearsal their place on the road is the time of the drop |
| Red hose | A public payment from your wallet | It plugs into whoever you paid: the three wallets, or the tank |
| Closed teal tank, "Your private balance" | The agent's confidential balance on NEAR Intents | It swells once when your deposit arrives. In the cutaway its level is the BNB left |
| Pump, "Nofunder pays" | The keeper making a withdrawal | Black hoses leave it only after the deposit is in |
| White ball on a hose | You, tracing one payment | It runs back to the payer. If that is the pump, the trail ends there |
| Pump screen and nozzle | The signed policy | "Paid" and a tilt, or "Refused" and a shake |
| Needle and logbook | The balance and the keeper's record | They change with each drop |
| Road signs | The limits of the privacy | They settle once |
| BNB Chain logo on the road sign and pump | The chain the wallets are on | The sign turns slowly |
| NEAR Intents logo on the tank, the record and the big pump | Who holds the balance, pays the drops and checks the rules | It stays still |
| Canopy, shop, flags, cacti, clouds, hills | Nothing: setting | Flags and clouds drift. Passing traffic, barrels and tyres were removed because they looked like more wallets |

## Cold reads

A reader who knew nothing about the project saw only the first screen, on desktop and phone, and then again with the headline and intro covered.

| Round | With text | Headline covered | What was wrong, and what we did |
| --- | --- | --- | --- |
| 1 | Product and user right | Product and user right | The buttons "You send it" and "Nofunder sends it" read like they move money. Nobody could tell whose the "Private balance" was, or where the last 0.004 BNB went. Its label hid car C. "0 of 3" was below the fold on a phone. "Try a day" and "Keeper app" meant nothing. All changed |
| 2 | Product and user right | Product and user right | The buttons still read as actions to one reader, and 0.0003 BNB was unexplained. Now "Paid by your wallet", "Paid by Nofunder" and "left after fees" |

Both readers still asked who holds the money and whether amounts and times can link the wallets. Those are fair questions, so the panel says amounts and times stay public and links to the limits.
