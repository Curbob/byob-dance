# MakeHuman dancers — license evidence (all inputs CC0)

Built by `build_dancer.py` (headless Blender 5.3.1 + MPFB 2.0.18 + VRM Add-on for Blender 4.10.8).
Output VRMs: `assets/avatars/mh_{jay,kenji,lena,priya}.vrm`, VRM 0.0 meta `licenseName: CC0`,
author `BYOB Dance (MakeHuman/MPFB2 base)`, allowedUser Everyone, commercial Allow
(violent/sexual usage: Disallow — family-friendly; CC0 itself places no restriction).

| Input | Used for | License evidence |
|---|---|---|
| MPFB2 bundled data: `base.obj` base mesh, macro + measure/breast targets, `game_engine` rig + weights | body, proportions, skeleton, skin weights | mpfb2 `LICENSE.ASSETS.md` = "Creative Commons CC0 1.0 Universal" — https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.ASSETS.md ; MakeHuman LICENSE.md: "The base mesh and proxies / Targets and modifiers / … These assets have been released under CC0 1.0 Universal" and §D "the MakeHuman project makes no claim whatsoever over output such as … Exports via direct integration (import via MPFB) … Graphical data generated via scripting or plugins" — https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md |
| makehuman_system_assets_cc0.zip → `eyes/low-poly` mesh | eyeballs (recoloured flat: `Eyes` iris, `Face_EyeWhite`) | pack page lists every asset "makehuman_system … CC0" — https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html ; `packs/makehuman_system_assets.json`: `"low-poly": {"license": "CC0", "author": "makehuman_system"}` ; file header: "This asset was explicitly released as CC0 in september 2020." |
| same pack → `clothes/shoes06` mesh | sneakers (sock part cut off, flat `Cloth_Shoes` + `Cloth_Soles`) | `"shoes06": {"license": "CC0", "author": "makehuman_system"}` ; header "explicitly released as CC0 in september 2020" |
| MakeHuman FAQ | exported models | "The exported models end up being licensed CC0 (Creative Commons Zero)." — https://static.makehumancommunity.org/oldsite/faq/can_i_sell_models_created_with_makehuman.html |

Not used: no hair/eyebrow/eyelash/skin textures and no system clothes other than shoes06 — garments, hair caps,
buns/ponytail, fedora, cap, headband and brows are modelled by the script (offset/cut copies of the CC0 body
surface or primitives). No textures at all in the output (flat MToon colours).
Tools (don't affect output license): Blender (GPL), MPFB (GPL-3.0 code), VRM add-on (MIT/GPL).
The 280 MB asset pack is downloaded to `tools/makehuman/dl/` (git-ignored):
`curl -L -o dl/makehuman_system_assets_cc0.zip https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip && unzip -q dl/makehuman_system_assets_cc0.zip -d dl/sys`
