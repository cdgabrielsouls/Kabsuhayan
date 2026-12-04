import { LayerGroup, LayersControl, TileLayer } from "react-leaflet";

export default function MapLayers({ defaultLayer = "street" }) {
  return (
    <LayersControl>
      <LayersControl.BaseLayer name="Street" checked={defaultLayer === "street"}>
        <TileLayer
          attribution="&copy; OpenStreetMap"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
      </LayersControl.BaseLayer>
      <LayersControl.BaseLayer name="Satellite" checked={defaultLayer === "satellite"}>
        <LayerGroup>
          <TileLayer
            attribution="Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
          <TileLayer
            attribution="Labels &copy; Esri"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
        </LayerGroup>
      </LayersControl.BaseLayer>
    </LayersControl>
  );
}
