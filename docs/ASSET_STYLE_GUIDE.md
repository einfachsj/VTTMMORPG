# `unterwegs` — Verbindlicher Asset Style Guide

> **Geltungsbereich:** Alle grafischen, 3D-gerenderten, kartografischen und Branding-Assets des Pathfinder-2E-MMO-RPGs **`unterwegs`** unter `client/assets/` und `assets/github/`.  
> **Status:** Verbindliche Art-Direction-Spezifikation für alle aktuellen und zukünftigen Agenten & Contributor.  
> **Lizenz- & ORC-Konformität:** 100 % eigenständige, originäre Eigenproduktionen. Keine Paizo-Iconics, keine geschützten Paizo-Setting-Artworks/Logos, keine Wasserzeichen, keine Dritt-Stock-Elemente mit unklarer Lizenz.

---

## 1. Farbpalette & Atmosphärische Grundregeln

Die visuelle Identität von **`unterwegs`** folgt einem **zurückhaltenden, edlen Dark-Fantasy-Minimalismus** — ruhig, atmosphärisch, handwerklich, mit viel Negativraum statt buntem Effekt-Overload.

| Rolle | Hex | RGB | Einsatzbereich |
| :--- | :---: | :---: | :--- |
| **Brand Obsidian Deep** | `#070b10` | `7, 11, 16` | GitHub-Banner, Logo-Avatar, ruhiger Negativraum |
| **Token Rim Obsidian** | `#0a0e16` | `10, 14, 22` | Äußerer Vignette-Rand aller Token-Porträts |
| **Token Studio Mid** | `#0d131c` | `13, 19, 28` | Kanonischer Studio-Hintergrund für alle Token-Generierungen |
| **Token Studio Center** | `#171f2b` | `23, 31, 43` | Sanfte zentrale Studio-Aufhellung hinter Kopf/Schultern |
| **Matte Antique Gold** | `#c8a45c` | `200, 164, 92` | Branding-Wortmarke `"unterwegs"`, Kompass-Signet, Premium-Akzente |
| **Aged Pewter / Iron** | `#4d545e` | `77, 84, 94` | Normaler Token-Rahmen (`frame_normal.png`) |
| **Matte Antique Bronze** | `#a37340` | `163, 115, 64` | Hauchdünne Innenlinie & Rautenkerben (`frame_normal.png`) |
| **Restrained Moonstone** | `#3d75b8` | `61, 117, 184` | Winzige facettierte Saphir-/Mondstein-Akzente (`frame_premium.png`) |

**Verbotene Stilelemente:**
- Kein grelles Cyan-/Magenta-Neon oder ausgebrannte Bloom-Kugeln
- Keine klobigen, dicken Industriemetall-Rahmen
- Keine individuellen Szenenhintergründe (Tavernen, Märkte, rote Funken, grüne Wälder, Dungeon-Bögen) in Token-Porträts
- Kein Text, keine Rahmen, keine Wasserzeichen in generierten Token-Porträts

---

## 2. Weltkarte V2 — 1:1 Master-Textur

- **Master-Datei:** `client/assets/maps/world_globe_albedo.png`
- **Auflösung & Format:** Exakt `2048 × 1024 px` (2:1 Equirectangular, `SAR 1:1`, `DAR 2:1`, `rgb24` PNG, verlustfrei komprimiert)
- **Skalierungsstandard:** `ffmpeg` mit `scale=2048:1024:flags=lanczos,setsar=1`
- **1:1-Mapping-Regel:**
  - Die Textur wird 1:1 auf den 3D-Globus (sphärische UV-Koordinaten) sowie auf die 2D-Weltkarte gemappt.
  - **Keine** eingebrannten Ortsnamen, Rahmen, Kompassrosen oder UI-Overlays in `world_globe_albedo.png` — Beschriftungen, Regionen und Marker werden stets dynamisch im Client gerendert.

---

## 3. 100 % Einheitliche Token-Porträts & Hintergrund-Pipeline

### 3.1 Kanonischer Token-Hintergrund (`token_backdrop_base.png`)
Alle Spieler-, NPC-, Monster- und friedlichen Kreaturen-Tokens teilen sich **mathematisch exakt denselben** ruhigen Obsidian-Schiefer-Radialverlauf:

- **Datei:** `client/assets/tokens/token_backdrop_base.png` (`512 × 512 px`, PNG)
- **Radialverlauf:** `#171f2b` (Zentrum, leicht +6 % nach oben für das Kopf-Halo verschoben) → `#0d131c` (Mittelzone `r ≈ 0.58`) → `#0a0e16` (äußerer Rand `r ≥ 0.96`)
- **Anti-Banding:** Deterministischer Triangular-Mikrodither (`Seed = 20260417`, `±0.45 LSB`) für absolut bandfreie dunkle Übergänge

### 3.2 Verbindliche Blickrichtung & Pose nach Rolle

Die Blickrichtung kommuniziert sofort die taktische Rolle auf der Battlemap und im UI:

| Rolle (`disposition`) | Kanonische Dateien (`client/assets/tokens/`) | Blickrichtung / Rotation | Ausdruck & Haltung |
| :--- | :--- | :--- | :--- |
| **Helden (`player`)** | `hero_human.png`, `hero_elf.png`, `hero_dwarf.png`, `hero_orc.png`, `hero_tengu.png` | **3/4-Profil nach RECHTS** | Ruhig, gefasst, entschlossen, heroisch |
| **NPCs (`npc`)** | `npc_innkeeper.png`, `npc_merchant.png` | **Frontal / leicht LINKS-VORNE** | Warmherzig, zugänglich, einladend |
| **Feindliche Monster (`hostile`)** | `monster_goblin.png`, `monster_orc_raider.png`, `monster_skeleton.png` | **Markant 3/4 nach LINKS** | Kampfbereit, bedrohlich, leicht aggressiv gedreht |
| **Friedliche Kreaturen (`peaceful`)** | `peaceful_cat.png` | **Entspannt seitlich / leicht frontal** | Ruhig, friedlich, neugierig-gelassen |

### 3.3 Einheitliches Licht- & Kompositions-Setup
- **Format:** `512 × 512 px`, RGB PNG, Brustbild (Head & Upper Shoulders) zentriert mit großzügigem dunklem Rand um Kopf/Ohren/Waffen, damit der kreisförmige Client-Clip (`rPx * 0.90` in `client/js/token-renderer.js`) nichts abschneidet.
- **Licht-Rig:** Sanftes warmes Golden-Amber Key-Light von oben links + dezentes kühles Schieferblau-Rimlight entlang der Silhouette.
- **Malstil:** Realistisch-malerischer Dark-Fantasy-RPG-Porträtstil mit klarer Pinselführung und gedeckter, natürlicher Farbpalette.

### 3.4 Master-Prompt-Baustein für neue Tokens
Beim Generieren neuer Porträts ist folgender Suffix-Block verbindlich zu verwenden (in kleinen Batches à max. 4 Bildern):

```text
Head and upper shoulders centered with generous empty dark margin around the head.
Completely plain, smooth, uniform solid very dark obsidian-slate studio backdrop (#0d131c),
absolutely NO background scenery, NO fog, NO smoke, NO sparks, NO circular frame, NO border,
NO text, NO watermark. Soft warm golden-amber key light from upper-left, subtle cool pale
slate-blue rim light along the silhouette edge, rich restrained painterly brushwork,
original fantasy character design.
```

### 3.5 Deterministisches Unify-Skript (`scripts/unify-token-assets.py`)
Jedes neue oder aktualisierte Token-Porträt **muss** durch `scripts/unify-token-assets.py` (Python 3 + Pillow + NumPy) laufen:

```bash
# Kanonischen Hintergrund erneuern & vorhandene Tokens idempotent vereinheitlichen:
python3 scripts/unify-token-assets.py

# Frische Roh-Porträts (z. B. tok_<name>_*.jpg) einspielen + QA-Kontaktbogen erzeugen:
python3 scripts/unify-token-assets.py \
  --source-dir /pfad/zu/rohbildern \
  --contact-sheet /tmp/token_qa_sheet.png
```

**Garantien des Skripts:**
1. Generiert `client/assets/tokens/token_backdrop_base.png` deterministisch neu.
2. Trennt den Studio-Hintergrund per randverbundenem 4-Nachbarschafts-Flood-Fill + schmalem `0.65 px`-Feather-Übergang (schützt dunkle Innenbereiche wie Rabenfedern oder Eisenrüstung und bewahrt feine Haare/Schnurrhaare).
3. Ersetzt 100 % der Hintergrundpixel durch `token_backdrop_base.png` (Eckpixel garantiert `RGB (10, 14, 22)` = `#0a0e16`).
4. Harmonisiert sanft den Studio-Belichtungspegel (`±6 %` Clamp) und legt eine weiche äußere Kreis-Vignette (`r = 0.76..1.03`) an, die bündig unter dem Blender-Rahmen abschließt.

---

## 4. Filigrane Fantasy-Token-Rahmen (Blender 5.1.2 Cycles)

- **Render-Skript:** `scripts/blender-render-assets.py`
- **Ausführung (Headless):**
  ```bash
  blender --background --python scripts/blender-render-assets.py
  ```
- **Render-Einstellungen:** Blender 5.1.2, Cycles CPU, `64 Samples` + OpenImageDenoise, `512 × 512 px`, `RGBA` (`film_transparent = True`), `AgX - Punchy` Tone Mapping (`exposure = 0.25`), orthogonale Top-Down-Kamera (`ortho_scale = 2.38`), weiche Studio-Reflexionskuppel + 4-Punkt-Softbox-Licht passend zum Token-Key-/Rim-Licht.

### 4.1 Rahmen-Spezifikationen & Client-Abstimmung

Beide Rahmen sind exakt auf den Clip-Kreis (`rPx * 0.90`) und `frameScale` (`2.18` Normal / `2.30` Premium) in `client/js/token-renderer.js` abgestimmt, sodass **kein Spalt** zwischen Porträt und Innenkante entsteht und der Ring dennoch schlank und filigran bleibt:

| Asset | Geometrie-Parameter (Blender Units) | Materialien & Details |
| :--- | :--- | :--- |
| **`client/assets/frames/frame_normal.png`** | Außenring: `major_r = 1.015`, `minor_r = 0.044` (`scale_z = 0.56`)<br>Fasenfuge: `major_r = 0.979`, `minor_r = 0.010`<br>Innenlinie: `major_r = 0.965`, `minor_r = 0.015` | Fein geschmiedetes Alt-Eisen/Zinn (`metallic=0.88`, `roughness=0.34`, dezente Mikro-Schmiedestruktur), hauchdünne matte Bronze-Innenlinie, 4 winzige Fantasy-Rautenkerben (N/E/S/W). |
| **`client/assets/frames/frame_premium.png`** | Außenring: `major_r = 1.005`, `minor_r = 0.042` (`scale_z = 0.55`)<br>Obsidian-Fuge: `major_r = 0.964`, `minor_r = 0.028`<br>Innenlinie: `major_r = 0.932`, `minor_r = 0.014` | Edles Champagner-Altgold (`metallic=0.94`, `roughness=0.23`), polierte dunkle Obsidian-Fuge, 4 durchgehende konisch verjüngte 3D-Bezier-Halbmond-/Blatt-Filigrane (N/E/S/W) + 4 winzige facettierte Mondstein-/Saphir-Akzente (`emission_strength=0.45`, dezent statt grell) + 4 diagonale Gold-Mikroperlen. |

---

## 5. Minimalistisches Fantasy-Branding (`assets/github/`)

Das offizielle Projekt-Branding für **`unterwegs`** verwendet ein einheitliches feinliniges **Kompassrosen- & Reiselaternen-Signet** in mattem Altgold auf tiefdunklem Wald-Obsidian (`#070b10`):

| Datei | Format & Maße | Gestaltungsvorgaben |
| :--- | :--- | :--- |
| **`assets/github/banner_unterwegs.png`** | `1280 × 720 px` (`16:9`, PNG) | Vast calm `#070b10` Wald-Obsidian-Grund mit hauchfeinem dunklem Smaragd-Zentrumsschimmer, viel Negativraum, feines goldenes Kompass-/Laternen-Signet mittig über dem exakt buchstabierten lowercase Serif-Schriftzug **`unterwegs`** in mattem Altgold (`#c8a45c`). Kein Untertitel, kein Bildgewusel, kein Rahmen. |
| **`assets/github/logo_unterwegs.png`** | `512 × 512 px` (`1:1`, PNG) | Identisches goldenes Kompass-/Laternen-Signet auf `#070b10` (ca. 62 % Füllgrad, großzügiger dunkler Rand), **ohne Text** — optimiert für GitHub-Avatar, README-Badge und App-Icon. |

---

## 6. Visuelle QA-Checkliste vor jedem Asset-Commit

1. **Visuelle Sichtung Pflicht:** Jedes neue oder geänderte Bild (`maps/`, `frames/`, `tokens/`, `assets/github/`) vor Commit visuell prüfen (inkl. Schreibprüfung bei Wortmarken!).
2. **Hintergrund-Verifikation:** Eckpixel jedes Tokens müssen exakt `#0a0e16` (`RGB 10, 14, 22`) liefern; keine Szenenreste, keine harten Kanten, keine Halos um Haare/Federn/Schnurrhaare.
3. **Blickrichtungs-Check:** Helden → rechts, NPCs → frontal/links-vorne, Monster → links, friedliche Wesen → entspannt seitlich/frontal.
4. **Rahmen-Komposition:** Tokens in normalem (`frame_normal.png`) und Premium-Rahmen (`frame_premium.png`) prüfen — nahtloser Abschluss ohne Lücken und ohne Überdeckung wichtiger Gesichtsmerkmale.
5. **Lizenz-Check:** Keine Dritt-Artworks, keine Paizo-Iconics, keine Wasserzeichen; alle Roh-Scratch-Dateien bleiben außerhalb des Git-Repositories.
