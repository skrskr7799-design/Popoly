# F8A.4 — Editorial Art Direction

Base: F8A.3 exact head 1663aecf79ee1bc0a0384e8c89a5e528781bc88b, CI #1731 successful. F7 global redesign and its existing art remain intact. This is the art-direction and approval checkpoint, not a claim that production images are installed.

## Contact sheet: 18 subjects, row-major order

A single proof sheet of 18 landscape thumbnails, arranged three columns by six rows, no embedded headings or text. Number references are external to the artwork. All images use plausible near-future 2035 documentary editorial photography: high-end AAA realism, restrained grading, authentic materials, deliberate composition, no logos, signage text, UI, holographic embellishments, watermarks or invented evidence. Each production image will be created individually after visual approval, not cropped from the proof sheet.

| # | Proposed art ID | Subject and shot | Usage gate |
|---|---|---|---|
| 01 | news-substation | Exterior of a modern regional substation at overcast dawn; intact equipment | Future actual outage report; do not imply destruction |
| 02 | news-grid-operations | Grid control room, operators seen from behind, abstract unreadable displays | Actual load constraint evidence |
| 03 | news-energy-pricing | Wide view of transmission pylons and utility infrastructure in late afternoon | Existing energy pricing records |
| 04 | news-logistics-delay | Cargo containers and crated equipment waiting in a logistics hub | Actual equipment delivery/procurement delay |
| 05 | news-silicon-vein | Semiconductor/equipment production floor, clean precision assembly | Supplier booking, actual equipment allocation |
| 06 | news-factory-expansion | Expanded modern manufacturing bay, industrial machinery and workers | Verified factory expansion |
| 07 | news-kestrel-construction | Data center construction site, structural shell and cranes | Actual capacity expansion start or delay; context only |
| 08 | news-kestrel-capacity | Completed data center interior, orderly server aisles | Actual commissioned capacity |
| 09 | news-asterion-demand | Large modern compute campus, calm architectural exterior | Demand forecast revision |
| 10 | news-commercial-terms | Close view of hands and contract papers in a sober executive meeting | Revised commercial terms; no invented named participants |
| 11 | news-contract-allocation | Neutral compute operations facility with server racks and glass partitions | Contract expiry or customer workload reallocation |
| 12 | news-infrastructure-authority | Austere institutional office building, stone and glass | Actual regulatory review |
| 13 | news-assurance-review | Desk with anonymous hands reviewing unmarked papers and folders | Future eligible audit evidence |
| 14 | news-service-credits | NodeWorks-style operations room with neutral servers and monitoring | Verified service-credit publication |
| 15 | news-cyber-disruption | Dark operations monitoring room, restrained amber incident indicators | Verified disruption; no attack mechanism |
| 16 | news-financial-district | Sophisticated regional financial district, evening streets | Market overview only when supported by record |
| 17 | news-quanta-pilot | Engineer in precision research laboratory, test equipment | Future actual Quanta pilot evidence |
| 18 | news-sovereign-meeting | Formal sovereign investment boardroom, anonymous delegates and city vista | Future actual investment record; canonical faces required if named |

## Production and integration

- Individually generated 16:9 masters; target 1536×864 or larger; WebP main and 768-pixel responsive variant, crop safe for cards.
- Incremental compressed total <= 5 MB subject to measurement. Validate dimensions, image bytes, checksum and asset usage manifest. Preserve F7 originals and existing fallbacks.
- Route artwork only via authoritative publication template and evidence. Reserved subjects remain unused until their event exists. No new public facts, inferred motives, prices, casualties, participants or gameplay effects from imagery.
- Use existing SceneArt and registry contract, lazy-load below fold, no new remote dependency. Update art verification and payload checks together.
- Production acceptance: actual rendered RU/EN desktop and mobile pages, no image-generated lettering; visual review before merge. Full F8A integration follows in A5.

## Approved compact pack and integration

Owner approved cropping concept sheets and additional variations instead of generating individual full-resolution masters for this pass. The prepared external archive contains 72 WebP files, four variants per subject, native crop sizes 304×171 to 400×225, 1,446,646 image bytes; no artificial upscaling. This supersedes the earlier proposed master/768px pair for the compact pack only. Large article covers will have limited resolution; full-size art remains a possible later upgrade.

Runtime selection hashes the publication ID and maps its semantic template to an evidence-safe subject. It is stable across language changes and reloads, and identical in feed and reader. Cyber illustrations with apparent attackers are excluded from selection; future event images remain reserved. Vite discovers installed local WebP files; missing or failed images fall back to original F7 SceneArt. No simulation or save changes.

The mobile upload and automated import succeeded: 72 WebP files and the SHA-256 manifest are present at ea08482cf28cb100b97efb79213d5b9d3675048d. The temporary ZIP is removed. CI now requires the complete pack, checks every checksum and verifies decoded covers in the feed and reader, across locale changes and reload; captures desktop and mobile editorial screenshots in Chromium and WebKit. Exact-head CI and visual review remain pending. Main remains unchanged.
