// GeneralSceneDescription.xml for MVR 1.6 (trusses only).
// Same catalogue part = one Symdef + one .glb in the archive (SPEC chapter 7).

import { mvrMatrix, type PlacedPart } from './placement'

export interface SymdefInfo {
  uuid: string
  name: string
  file: string // .glb file name inside the archive
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const U = (s: string): string => s.toUpperCase()

function matrixText(p: PlacedPart): string {
  return mvrMatrix(p)
    .map((row) => `{${row.map((n) => n.toFixed(6)).join(',')}}`)
    .join('')
}

export function sceneXml(
  parts: PlacedPart[],
  symdefs: Map<string, SymdefInfo>, // by catalogId
  layerUuid: string
): string {
  const defs = [...symdefs.values()]
    .map(
      (s) => `      <Symdef name="${esc(s.name)}" uuid="${U(s.uuid)}">
        <ChildList>
          <Geometry3D fileName="${esc(s.file)}"/>
        </ChildList>
      </Symdef>`
    )
    .join('\n')

  const trusses = parts
    .map((p) => {
      const s = symdefs.get(p.catalogId)
      if (!s) throw new Error(`no symdef for ${p.catalogId}`)
      return `          <Truss name="${esc(p.catalogId)}" uuid="${U(p.uuid)}">
            <Matrix>${matrixText(p)}</Matrix>
            <Geometries>
              <Symbol uuid="${U(crypto.randomUUID())}" symdef="${U(s.uuid)}"/>
            </Geometries>
          </Truss>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<GeneralSceneDescription verMajor="1" verMinor="6" provider="StageForge" providerVersion="0.0.1">
  <Scene>
    <AUXData>
${defs}
    </AUXData>
    <Layers>
      <Layer name="Truss" uuid="${U(layerUuid)}">
        <ChildList>
${trusses}
        </ChildList>
      </Layer>
    </Layers>
  </Scene>
</GeneralSceneDescription>
`
}
