"use client";

import { useEffect, useRef, useState } from "react";

import { MapContainer, TileLayer, useMap } from "react-leaflet";

import "leaflet/dist/leaflet.css";

import {
  PlusOutlined,
  MinusOutlined,
  AimOutlined,
  CheckCircleOutlined,
  LoadingOutlined,
} from "@ant-design/icons";
import L from "leaflet";

/* ==========================================
   DEFAULT LOCATION
   ASKARI MONUMENT - DAR ES SALAAM
========================================== */

export const DEFAULT_LOCATION = {
  latitude: -6.81663,
  longitude: 39.28948,
};

/* ==========================================
   MAP
========================================== */

export default function LocationAddMap({
  latitude,
  longitude,
  editing = true,
  onChange,
}) {
  const hasLatitudeValue =
    latitude !== null &&
    latitude !== undefined &&
    String(latitude).trim() !== "";

  const hasLongitudeValue =
    longitude !== null &&
    longitude !== undefined &&
    String(longitude).trim() !== "";

  const parsedLatitude = hasLatitudeValue ? Number(latitude) : NaN;

  const parsedLongitude = hasLongitudeValue ? Number(longitude) : NaN;

  const hasValidCoordinates =
    hasLatitudeValue &&
    hasLongitudeValue &&
    Number.isFinite(parsedLatitude) &&
    Number.isFinite(parsedLongitude) &&
    parsedLatitude >= -90 &&
    parsedLatitude <= 90 &&
    parsedLongitude >= -180 &&
    parsedLongitude <= 180;

  const [initialLocation, setInitialLocation] = useState(null);

  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const initialCoordinatesRef = useRef({
    hasValidCoordinates,
    latitude: parsedLatitude,
    longitude: parsedLongitude,
  });

  /* ==========================================
     GET USER LOCATION FIRST
  ========================================== */

  useEffect(() => {
    let cancelled = false;

    const initialCoordinates = initialCoordinatesRef.current;

    const updateInitialLocation = (location, updateForm = false) => {
      if (cancelled) return;

      setInitialLocation(location);

      if (updateForm && onChangeRef.current) {
        onChangeRef.current(location);
      }
    };

    /*
     * Existing coordinates have priority.
     */

    if (initialCoordinates.hasValidCoordinates) {
      updateInitialLocation({
        latitude: initialCoordinates.latitude,
        longitude: initialCoordinates.longitude,
      });

      return () => {
        cancelled = true;
      };
    }

    /*
     * Browser does not support geolocation.
     */

    if (!navigator.geolocation) {
      updateInitialLocation(DEFAULT_LOCATION);

      return () => {
        cancelled = true;
      };
    }

    /*
     * Get current user location.
     */

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLocation = {
          latitude: Number(position.coords.latitude.toFixed(6)),

          longitude: Number(position.coords.longitude.toFixed(6)),
        };

        updateInitialLocation(userLocation, true);
      },

      () => {
        /*
         * Use fallback only as map center.
         * Do not automatically save it as the
         * event location.
         */

        updateInitialLocation(DEFAULT_LOCATION);
      },

      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );

    return () => {
      cancelled = true;
    };
  }, []);

  /* ==========================================
     WAIT FOR INITIAL LOCATION
  ========================================== */

  if (!initialLocation) {
    return (
      <div className="sw-details-map-loading">
        <span>Locating...</span>
      </div>
    );
  }

  const mapLatitude = hasValidCoordinates
    ? parsedLatitude
    : initialLocation.latitude;

  const mapLongitude = hasValidCoordinates
    ? parsedLongitude
    : initialLocation.longitude;

  return (
    <MapContainer
      center={[mapLatitude, mapLongitude]}
      zoom={12}
      scrollWheelZoom={false}
      dragging={editing}
      doubleClickZoom={false}
      touchZoom={editing}
      zoomControl={false}
      attributionControl={true}
      className="sw-details-map-container"
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />

      <CenterLocationPicker onChange={editing ? onChange : undefined} />

      <MapLocationUpdater
        latitude={hasValidCoordinates ? parsedLatitude : null}
        longitude={hasValidCoordinates ? parsedLongitude : null}
      />

      <MapResizeHandler />

      <MapControls editing={editing} onLocationChange={onChange} />
    </MapContainer>
  );
}

/* ==========================================
   UPDATE MAP WHEN COORDINATES CHANGE
========================================== */

function MapLocationUpdater({ latitude, longitude }) {
  const map = useMap();

  useEffect(() => {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return;
    }

    const center = map.getCenter();

    const sameLocation =
      Math.abs(center.lat - latitude) < 0.000001 &&
      Math.abs(center.lng - longitude) < 0.000001;

    if (sameLocation) {
      return;
    }

    map.setView([latitude, longitude], map.getZoom(), {
      animate: false,
    });
  }, [map, latitude, longitude]);

  return null;
}

/* ==========================================
   CENTER LOCATION PICKER
========================================== */

function CenterLocationPicker({ onChange }) {
  const map = useMap();

  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const updateLocation = () => {
      if (!onChangeRef.current) return;

      const center = map.getCenter();

      const longitude = LngNormalize(center.lng);

      onChangeRef.current({
        latitude: Number(center.lat.toFixed(6)),
        longitude: Number(longitude.toFixed(6)),
      });
    };

    /*
     * Save location after the user drags the map.
     */

    map.on("dragend", updateLocation);

    return () => {
      map.off("dragend", updateLocation);
    };
  }, [map]);

  return (
    <div className="sw-details-map-center-marker">
      <div className="sw-details-location-marker-wrapper">
        <div className="sw-details-location-pulse" />

        <div className="sw-details-location-marker-inner">
          <svg
            width="50"
            height="50"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 21C12 21 19 15.5 19 9.5C19 5.91 15.87 3 12 3C8.13 3 5 5.91 5 9.5C5 15.5 12 21 12 21Z"
              fill="#ff7a00"
              stroke="white"
              strokeWidth="1.5"
            />

            <circle cx="12" cy="9.5" r="2.5" fill="white" />
          </svg>
        </div>
      </div>
    </div>
  );
}

/* ==========================================
   NORMALIZE LONGITUDE
========================================== */

function LngNormalize(longitude) {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

/* ==========================================
   MAP RESIZE HANDLER
========================================== */

function MapResizeHandler() {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 100);

    const handleResize = () => {
      map.invalidateSize();
    };

    window.addEventListener("resize", handleResize);

    return () => {
      clearTimeout(timer);

      window.removeEventListener("resize", handleResize);
    };
  }, [map]);

  return null;
}

/* ==========================================
   CUSTOM MAP CONTROLS
========================================== */

function MapControls({ editing, onLocationChange }) {
  const map = useMap();

  const [locating, setLocating] = useState(false);
  const controlsRef = useRef(null);
  const confirmRef = useRef(null);

  useEffect(() => {
    for (const element of [controlsRef.current, confirmRef.current]) {
      if (element) {
        L.DomEvent.disableClickPropagation(element);
        L.DomEvent.disableScrollPropagation(element);
      }
    }
  }, [editing]);

  const handleZoomIn = () => {
    map.zoomIn();
  };

  const handleZoomOut = () => {
    map.zoomOut();
  };

  /* ==========================================
     LOCATE CURRENT USER
  ========================================== */

  const handleLocateMe = () => {
    if (!editing || !navigator.geolocation) {
      return;
    }

    setLocating(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = Number(position.coords.latitude.toFixed(6));

        const longitude = Number(position.coords.longitude.toFixed(6));

        map.setView([latitude, longitude], 13, {
          animate: false,
        });

        if (onLocationChange) {
          onLocationChange({
            latitude,
            longitude,
          });
        }

        setLocating(false);
      },

      (error) => {
        console.log("Unable to get current location:", error.message);

        setLocating(false);
      },

      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  };

  /* ==========================================
     CONFIRM CURRENT MAP CENTER
  ========================================== */

  const handleSelectLocation = () => {
    if (!editing || !onLocationChange) {
      return;
    }

    const center = map.getCenter();

    onLocationChange({
      latitude: Number(center.lat.toFixed(6)),

      longitude: Number(LngNormalize(center.lng).toFixed(6)),
    });
  };

  return (
    <>
      <div ref={controlsRef} className="sw-details-map-controls">
        {/* LOCATE ME */}

        {editing && (
          <button
            type="button"
            className="sw-map-control-button sw-map-locate-button"
            onClick={handleLocateMe}
            disabled={locating}
            aria-label="Locate my location"
            title="Locate my location"
          >
            {locating ? <LoadingOutlined spin /> : <AimOutlined />}
          </button>
        )}

        {/* ZOOM IN */}

        <button
          type="button"
          className="sw-map-control-button sw-map-zoom-button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
        >
          <PlusOutlined />
        </button>

        {/* ZOOM OUT */}

        <button
          type="button"
          className="sw-map-control-button sw-map-zoom-button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
        >
          <MinusOutlined />
        </button>
      </div>

      {/* SELECT CURRENT LOCATION */}

      {editing && (
        <div ref={confirmRef} className="sw-location-confirm">
          <button
            type="button"
            className="sw-map-confirm-button"
            onClick={handleSelectLocation}
          >
            <CheckCircleOutlined />
            <span>Use This Location</span>
          </button>
        </div>
      )}
    </>
  );
}
