# DiscStacked store listing (Google Play and App Store)

Limits checked Dec 24 2026. Play: name 30, short description 80, full description 4,000.
Apple: name 30, subtitle 30, promotional text 170, keywords 100, description 4,000.
The earlier name check found no store app or live trademark close enough to "DiscStacked" to cause trouble.

## Store title (both stores, 30 max, this is 29)

DiscStacked: Media Collection

The name under the icon on the phone stays "DiscStacked".

## Google Play short description (80 max, this is 76)

Catalog your DVDs, Blu-rays, 4K, CDs, vinyl and games. Scan barcodes to add.

## Apple subtitle (30 max, this is 29)

Movies, music & games catalog

## Apple promotional text (170 max, this is 122; can change any time without review)

Scan a barcode and every disc in the case is logged, down to the edition. Built for collectors of movies, music and games.

## Apple keywords (100 max, this is 94; no words already in the title or subtitle)

dvd,bluray,4k,uhd,cd,vinyl,record,barcode,collector,library,inventory,steelbook,boxset,tv,film

Leave out other apps' and brands' names (other collection apps, streaming or console brands).

## Full description (both stores, 4,000 max, this is 1685)

```text
DiscStacked is a catalog for collectors of physical media: movies on DVD, Blu-ray and 4K, TV box sets, concert films, CDs and vinyl, and video games on every platform.

SCAN TO ADD
Point your camera at a barcode and DiscStacked looks it up and fills in the details and artwork. Got a big shelf to get through? Bulk scan mode, including a Bluetooth barcode scanner, adds one case after another.

EVERY EDITION COUNTS
Each barcode is its own package with its own contents, so five versions of the same film stay five separate items. Every package lists its discs and their formats: DVD, Blu-ray, 4K, 3D, bonus discs and digital codes.

MOVIES, TV, MUSIC AND GAMES
Separate tabs keep movies, TV, music films, albums and games organized, each with search, filters and an A to Z rail for big collections.

WANT LISTS
Mark what you're hunting for, from a missing season to an out-of-print pressing, so you know what to grab when you see it.

SEE YOUR COLLECTION
Collection stats show what you own by format and platform, plus what you've ripped or also own digitally. Can't decide what to put on? Let the randomizer pick from your shelf.

SHARE IT
Send a link to your collection so friends can browse what you own.

BRING IT WITH YOU
Import an existing catalog from a CLZ export or a spreadsheet (CSV, Excel or JSON).

Your collection syncs to your account, so it's the same on your phone and on discstacked.app. You can delete your account at any time in the app.

Free to use, with no ads.

Movie and TV details come from TMDB, game details from IGDB and RAWG, and music details from Discogs and the Cover Art Archive. DiscStacked uses the TMDB API but isn't endorsed or certified by TMDB.
```

## Notes for review

- "Delete your account ... in the app" is true once the in-app Delete account (PR 26) is live.
  Both stores require it before submission.
- CSV and JSON export may not save inside the Android app (see docs/STORE-APPS.md), so the
  listing doesn't mention export.
- The detail screen can generate cover art with an outside AI image service. Google Play's
  AI-generated content policy asks apps with that kind of feature to let people report offensive
  results, and Apple reviews it the same way. Before submitting, either add a report option or
  hide that button in the store apps. The listing doesn't mention it.

## Other fields

- Category: Entertainment on both stores (Lifestyle also fits)
- Price: Free, no purchases inside the app, no ads
- Website / support / marketing URL: https://discstacked.app
- Privacy policy: https://discstacked.app/privacy
- Contact email: support@discstacked.app
- Age rating: Teen / 12+ is the safe answer, since covers and titles of movies and games can show
  mature themes; answer the questionnaires as they ask.
- Data safety (Play) and privacy labels (Apple): account email; your collection; camera used
  only for barcode scans and not stored; analytics as listed on the privacy page.
- App Review notes: give a demo account (email sign-in) with a collection already in it.

# Screenshot plan

Capture at 1206 x 2622 (portrait). That's Apple's required iPhone size, and Google Play accepts it
too (long side at most 2.3 times the short side, 1080 px or more for promotion). Up to 10 on Apple,
2 to 8 on Play; DiscStacked's set is 8.

Use a demo account, not your own, unless you're happy to show your real shelf: 40 or more items
across movies, TV, music and games, at least one film in several editions (DVD, Blu-ray, 4K
steelbook), a multi-film box set, a few CDs and vinyl, and a few want-list items.
No real email showing.

| # | Screen | Caption (one short line above the phone) |
|---|---|---|
| 1 | Movies tab, poster grid, full shelf | Your whole collection, beautifully organized |
| 2 | Barcode scan (camera or Add with barcode) | Scan a barcode to add it |
| 3 | One film's detail with several editions | Every edition, tracked separately |
| 4 | A box set's detail listing each disc and format | Every disc in the case |
| 5 | Music tab with CDs and vinyl | Music on CD and vinyl, too |
| 6 | Games tab across platforms | Games on every platform |
| 7 | Collection stats | See what you own at a glance |
| 8 | Shared collection page | Share your shelf with friends |

Caption style: white text on black with the arrow mark's silver and a touch of gold, the screenshot
inset below. No prices, no "free" claims, no studio, label or console logos as the focus of a shot.

How to capture on the main PC: open discstacked.app in Chrome signed in to the demo account,
press F12, turn on the device toolbar (Ctrl+Shift+M), Edit > Add custom device: width 402,
height 874, device pixel ratio 3, mobile. Use the toolbar's ... menu > Capture screenshot for each
screen and save them as 01.png to 08.png in `store-assets/screenshots-raw/`. Shot 2 needs a
camera view, so take it on a phone, or show the barcode entry box instead.
