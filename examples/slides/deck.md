---
title: Shimu Slides — Pure Kuda Flagship Deck
subtitle: Zero-JS rendering, .kdm widgets, charts, diagrams, cues, and MathML
author: Shimu Core Team
date: 2026-12-29
theme: aurora
transition: fade
aspect: 16:9
math: true
pack: shimu-demo
show-progress: true
---
```yaml
id: cover
layout: title
cues: title, badge
```
# Shimu Slides

Pure Kuda + `.kdm` + `@layer` CSS — zero handwritten JavaScript.

:::badge v1.0 {tone="accent"}
Flagship Demo
:::

<notes>Welcome! Point out that transitions animate .slide-stage so fit-scale never collides.</notes>
---
```yaml
id: metrics
layout: bento
```
# Performance Snapshot

:::bento {cols="3" gap="16px"}
:::card SSR Throughput {tone="glass"}
:::metric Latency {value="0.4" unit="ms" delta="-82%" trend="down"}
:::
:::
:::

<Gauge value="94" max="100" unit="%" label="Pure Kuda Coverage" kind="ring" tone="ok" target="90" />
<Timer duration="05:00" label="Live Demo" />
---
```yaml
id: data-viz
layout: split
```
# Revenue & Adoption

<Chart type="bar" title="Quarterly Growth" caption="Parsed with std.csv">
label,value
Q1,18
Q2,32
Q3,47
Q4,68
</Chart>

<QrCode value="https://shimu.dev/slides" ecc="M" size="180" caption="Scan for docs" />
---
```yaml
id: code-steps
layout: code-focus
```
# Expressive Code Steps

```kd {1-2|3-4} title="snippet.kd" lineNumbers start=1
func RenderDeck(src: []u8) { // [!code highlight]
    var d: Deck // [!code ++]
    Parse(src, b"deck.md", &mut d) // [!code focus]
    WriteDeckChunks(&d, &opts, &mut w)
}
```

<<< ./snippets/snippet.kd 1-4
---
```yaml
id: architecture
layout: center
```
# Single-Pass Architecture

```mermaid
flowchart LR
  md[deck.md] -->|Parse| ast[slides/deck]
  ast -->|Theme| css[@layer CSS]
  ast -->|Stream| html[ChunkWriter]
```

Inline energy check: $E = mc^2$
---
```yaml
id: closing
layout: quote
```
# Built for clarity

:::pullquote {author="Shimu" role="Pure Kuda Web Stack"}
Presentations should compile as cleanly as the software they explain.
:::
