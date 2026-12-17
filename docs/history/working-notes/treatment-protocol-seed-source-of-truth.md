# Treatment-protocol seed: source of truth

**Purpose:** This is the agreed reference inventory for the treatment-protocol seed work. It records the protocols, stage workflows, and UI scope shown in the supplied Treatment Protocols and Treatment Plan screenshots.

## Source and interpretation

- **Source:** the user-supplied Treatment Protocols list and Treatment Plan screenshots on 2026-10-02.
- **Scope rule:** a protocol is **whole-mouth / arch** only when it appears in the Treatment Plan screen's `WHOLE-MOUTH / ARCH PROCEDURES` section. All other protocols are **individual tooth** protocols, because they are selected from the tooth chart.
- **Important:** scope in this document describes the existing application's UI routing. It is not a clinical recommendation. In particular, `RPD` is classified as individual tooth because it is not present in the whole-mouth / arch section of the supplied screen.
- Stage names preserve the source meaning. Obvious casing and spacing inconsistencies have been made consistent for readability; they must be confirmed before exact production labels are finalised.

## Inventory summary

| Measure | Total |
| --- | ---: |
| Protocols | 19 |
| Listed stages | 81 |
| Individual-tooth protocols | 12 |
| Individual-tooth stages | 61 |
| Whole-mouth / arch protocols | 7 |
| Whole-mouth / arch stages | 20 |

## Complete protocol inventory

| # | Protocol | Scope | Stages | Notes |
| ---: | --- | --- | ---: | --- |
| 1 | Root Canal + Crown | Individual tooth | 9 | Canal tracking |
| 2 | Surgical Wisdom Extraction | Individual tooth | 5 | |
| 3 | Orthodontics (Braces) | Whole-mouth / arch | 5 | |
| 4 | Complete Denture | Whole-mouth / arch | 7 | |
| 5 | Scaling & Polish | Whole-mouth / arch | 4 | |
| 6 | Composite Filling | Individual tooth | 9 | |
| 7 | Crown & Bridges | Individual tooth | 5 | |
| 8 | Pedo-dontics | Individual tooth | 6 | Canal tracking |
| 9 | Extraction | Individual tooth | 6 | Graded I/II/III |
| 10 | RPD | Individual tooth | 6 | UI scope; see interpretation note above |
| 11 | Others | Individual tooth | 4 | |
| 12 | diamond | Individual tooth | 2 | Source label is lower-case |
| 13 | Simple Extraction | Individual tooth | 2 | |
| 14 | Single Implant | Individual tooth | 4 | |
| 15 | Mobility | Individual tooth | 3 | Graded I/II/III |
| 16 | Fluoride Gel | Whole-mouth / arch | 1 | |
| 17 | Retainers | Whole-mouth / arch | 1 | |
| 18 | Night Guard | Whole-mouth / arch | 1 | |
| 19 | Sports Guard | Whole-mouth / arch | 1 | |

## Individual-tooth protocol workflows

### 1. Root Canal + Crown

`Consultation` → `IOPAR` → `RCT cleaning and shaping` → `RCT cleaning and shaping` → `obturation` → `post core` → `tooth prep and impression` → `crown fitting` → `GP removal`

### 2. Surgical Wisdom Extraction

`Consultation` → `surgical extraction normal` → `suture removal` → `IOPAR X-ray` → `surgical extraction difficult`

### 6. Composite Filling

`Composite restoration small` → `composite restoration deep` → `pulp capping with MTA` → `anterior build-up` → `GIC restoration` → `SDF` → `composite with base liner` → `consultation` → `IOPAR`

### 7. Crown & Bridges

`Zirconia` → `metal ceramic (PFM)` → `metal` → `recementation` → `crown removal`

### 8. Pedo-dontics

`Pulpectomy opening` → `cleaning/shaping` → `obturation & filling` → `consultation` → `IOPAR` → `baby-tooth crown`

### 9. Extraction

`Grade 3 mobile` → `normal extraction` → `root stumps` → `baby tooth with LA` → `baby tooth without LA` → `difficult extraction`

### 10. RPD

`Impression` → `consultation` → `acrylic base plate + 1 tooth` → `each tooth for acrylic` → `flexible base plate + 1 tooth` → `each tooth for flexible`

### 11. Others

`Diamond` → `fluoride` → `night guard` → `retainer`

### 12. diamond

`Consultation` → `diamond`

### 13. Simple Extraction

`Simple extraction` → `healing review`

### 14. Single Implant

`Consultation & CBCT` → `implant placement (surgical)` → `osseointegration healing review` → `abutment + crown`

### 15. Mobility

`Scaling and root planing` → `splinting` → `extraction`

## Whole-mouth / arch protocol workflows

### 3. Orthodontics (Braces)

`Records + bracket bonding` → `monthly adjustment` → `monthly adjustment` → `debond + retainer` → `consultation`

### 4. Complete Denture

`Primary impressions` → `bite registration` → `try-in` → `denture fit` → `1-week review` → `consultation` → `secondary impression`

### 5. Scaling & Polish

`Gross scaling` → `deep scaling` → `polishing` → `consultation`

### 16. Fluoride Gel

`Fluoride gel application`

### 17. Retainers

`Retainer delivery`

### 18. Night Guard

`Night-guard delivery`

### 19. Sports Guard

`Sports-guard delivery`

## Pricing shown in the source

The source list shows a total price of **Rs 0** for every listed protocol except **Orthodontics (Braces)**, which shows **Rs 500**. These displayed totals should not be treated as the final clinical fee schedule without separate approval.
