// A small, made-up GDTF for tests ("StageForge Test Spot"). Not a real device.

import JSZip from 'jszip'

export const TEST_GDTF_XML = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<GDTF DataVersion="1.2">
  <FixtureType Name="Test Spot" ShortName="TSpot" LongName="StageForge Test Spot" Manufacturer="StageForge Test"
               FixtureTypeID="11111111-2222-3333-4444-555555555555" RefFT="" Thumbnail="" Description="test only">
    <PhysicalDescriptions>
      <Properties>
        <Weight Value="12.500000"/>
      </Properties>
    </PhysicalDescriptions>
    <Models>
      <Model Name="Base" Length="0.300000" Width="0.200000" Height="0.100000" PrimitiveType="Cube"/>
      <Model Name="Head" Length="0.200000" Width="0.200000" Height="0.300000" PrimitiveType="Cube"/>
      <Model Name="Pixel" Length="0.050000" Width="0.050000" Height="0.010000" PrimitiveType="Cube"/>
    </Models>
    <Geometries>
      <Geometry Name="Base" Model="Base" Position="{1,0,0,0}{0,1,0,0}{0,0,1,0}{0,0,0,1}">
        <Axis Name="Head" Model="Head" Position="{1,0,0,0}{0,1,0,0}{0,0,1,-0.200000}{0,0,0,1}">
          <Beam Name="Beam" Position="{1,0,0,0}{0,1,0,0}{0,0,1,-0.150000}{0,0,0,1}"/>
        </Axis>
        <GeometryReference Name="Pixel 1" Geometry="Pixel" Position="{1,0,0,-0.05}{0,1,0,0}{0,0,1,-0.35}{0,0,0,1}">
          <Break DMXOffset="5" DMXBreak="1"/>
        </GeometryReference>
        <GeometryReference Name="Pixel 2" Geometry="Pixel" Position="{1,0,0,0.05}{0,1,0,0}{0,0,1,-0.35}{0,0,0,1}">
          <Break DMXOffset="8" DMXBreak="1"/>
        </GeometryReference>
      </Geometry>
      <Geometry Name="Pixel" Model="Pixel" Position="{1,0,0,0}{0,1,0,0}{0,0,1,0}{0,0,0,1}"/>
    </Geometries>
    <DMXModes>
      <DMXMode Name="Basic (4ch)" Geometry="Base">
        <DMXChannels>
          <DMXChannel DMXBreak="1" Offset="1" Geometry="Base"/>
          <DMXChannel DMXBreak="1" Offset="2,3" Geometry="Head"/>
          <DMXChannel DMXBreak="1" Offset="4" Geometry="Beam"/>
          <DMXChannel DMXBreak="1" Offset="None" Geometry="Base"/>
        </DMXChannels>
      </DMXMode>
      <DMXMode Name="Pixel (10ch)" Geometry="Base">
        <DMXChannels>
          <DMXChannel DMXBreak="1" Offset="1,2" Geometry="Head"/>
          <DMXChannel DMXBreak="1" Offset="3" Geometry="Beam"/>
          <DMXChannel DMXBreak="1" Offset="1" Geometry="Pixel"/>
          <DMXChannel DMXBreak="1" Offset="2" Geometry="Pixel"/>
          <DMXChannel DMXBreak="1" Offset="3" Geometry="Pixel"/>
        </DMXChannels>
      </DMXMode>
    </DMXModes>
  </FixtureType>
</GDTF>
`

export const TEST_GDTF_FILE = 'StageForge@Test_Spot.gdtf'

export async function testGdtfBytes(xml = TEST_GDTF_XML): Promise<Uint8Array> {
  const zip = new JSZip()
  zip.file('description.xml', xml)
  return zip.generateAsync({ type: 'uint8array' })
}
