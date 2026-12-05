/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useEffect, useState } from "react";

import dynamic from "next/dynamic";

import {
  EnvironmentOutlined,
  AppstoreOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons";

import { Input, InputNumber, Select, Spin } from "antd";

import { useNotify } from "@/components/common/NotificationProvider";

import { toSmartTitleCase } from "@/lib/utils/char";

import { loadAmenityAll } from "@/services/agent/coreService";

import "@/styles/event/locationamenities.css";

const LocationAddMap = dynamic(() => import("./LocationAddMap"), {
  ssr: false,
  loading: () => (
    <div className="sw-details-map-loading">
      <Spin />
      <span>Loading map...</span>
    </div>
  ),
});

export const LocationAmenities = ({
  values,
  errors,
  touched,
  setTouched,
  setFieldValue,
  handleChange,
  handleBlur,
  getError,
}) => {
  const [amenities, setAmenities] = useState([]);

  const [loadingAmenities, setLoadingAmenities] = useState(false);

  const notify = useNotify();

  /* ==========================================
     LOAD AMENITIES
  ========================================== */

  useEffect(() => {
    const fetchAmenities = async () => {
      setLoadingAmenities(true);

      try {
        const resp = await loadAmenityAll();

        setAmenities(Array.isArray(resp) ? resp : resp?.results || []);
      } catch (error) {
        const responseData = error?.response?.data;

        let errorMessage = "Something went wrong. Please try again.";

        if (typeof responseData === "string") {
          errorMessage = responseData;
        } else if (responseData?.error) {
          errorMessage = responseData.error;
        } else if (responseData?.detail) {
          errorMessage = responseData.detail;
        } else if (responseData?.message) {
          errorMessage = responseData.message;
        } else if (responseData && typeof responseData === "object") {
          const firstKey = Object.keys(responseData)[0];
          const firstError = responseData[firstKey];

          if (Array.isArray(firstError)) {
            errorMessage = `${firstError[0]}`;
          }
        }

        notify.error("Failed to load amenities", errorMessage);
      } finally {
        setLoadingAmenities(false);
      }
    };

    fetchAmenities();
  }, []);

  /* ==========================================
     UPDATE LOCATION FROM MAP
  ========================================== */

  const handleLocationChange = ({ latitude, longitude }) => {
    setFieldValue("latitude", latitude);
    setFieldValue("longitude", longitude);

    setTouched(
      {
        ...touched,
        latitude: true,
        longitude: true,
      },
      false,
    );
  };

  /* ==========================================
     RENDER
  ========================================== */

  return (
    <div className="sw-form-step">
      {/* STEP HEADER */}

      <div className="sw-form-step-header">
        <div className="sw-form-step-header-icon">
          <EnvironmentOutlined />
        </div>

        <div>
          <h3>Location & Amenities</h3>

          <p>
            Specify where the event takes place and the available facilities.
          </p>
        </div>
      </div>

      {/* ADDRESS */}

      <div className="row">
        <div className="col-12">
          <div className="sw-form-field">
            <label>
              Address
              <span>*</span>
            </label>

            <Input
              name="address"
              value={values.address}
              placeholder="Enter location as Place, City"
              className={`sw-form-control ${
                getError("address") ? "sw-form-control-error" : ""
              }`}
              onChange={handleChange}
              onBlur={handleBlur}
            />

            {getError("address") && (
              <span className="sw-form-error">{errors.address}</span>
            )}
          </div>
        </div>
      </div>

      {/* MAP LOCATION */}

      <div className="row mt-3">
        <div className="col-12">
          <div className="sw-form-field">
            <label>
              Event Location
              <span>*</span>
            </label>

            <div
              className={`sw-location-map-wrapper ${
                getError("latitude") || getError("longitude")
                  ? "sw-location-map-error"
                  : ""
              }`}
            >
              <LocationAddMap
                latitude={values.latitude}
                longitude={values.longitude}
                editing={true}
                onChange={handleLocationChange}
              />
            </div>

            <div className="sw-location-note">
              <InfoCircleOutlined />

              <span>
                Move the map until the location marker points to the exact event
                location. You can also use the location button to find your
                current position.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* COORDINATES */}

      <div className="row mt-3">
        {/* LATITUDE */}

        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>
              Latitude
              <span>*</span>
            </label>

            <InputNumber
              name="latitude"
              value={values.latitude}
              min={-90}
              max={90}
              precision={6}
              controls={false}
              placeholder="Enter latitude"
              className={`sw-form-control ${
                getError("latitude") ? "sw-form-control-error" : ""
              }`}
              onChange={(value) => setFieldValue("latitude", value)}
              onBlur={() =>
                setTouched({
                  ...touched,
                  latitude: true,
                })
              }
            />

            {getError("latitude") && (
              <span className="sw-form-error">{errors.latitude}</span>
            )}
          </div>
        </div>

        {/* LONGITUDE */}

        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>
              Longitude
              <span>*</span>
            </label>

            <InputNumber
              name="longitude"
              value={values.longitude}
              min={-180}
              max={180}
              precision={6}
              controls={false}
              placeholder="Enter longitude"
              className={`sw-form-control ${
                getError("longitude") ? "sw-form-control-error" : ""
              }`}
              onChange={(value) => setFieldValue("longitude", value)}
              onBlur={() =>
                setTouched({
                  ...touched,
                  longitude: true,
                })
              }
            />

            {getError("longitude") && (
              <span className="sw-form-error">{errors.longitude}</span>
            )}
          </div>
        </div>
      </div>

      {/* AMENITIES SECTION */}

      <div className="sw-location-amenities-section">
        <div className="sw-location-amenities-header">
          <div className="sw-location-amenities-icon">
            <AppstoreOutlined />
          </div>

          <div className="sw-location-amenities-title">
            <h4>Amenities & Facilities</h4>

            <p>Select the facilities available at the event location.</p>
          </div>

          <span className="sw-location-optional">Optional</span>
        </div>

        {/* AMENITIES SELECT */}

        <div className="row mt-3">
          <div className="col-12">
            <div className="sw-form-field">
              <label>Available Amenities</label>

              <Select
                mode="multiple"
                value={values.amenities || []}
                placeholder="Select available amenities"
                loading={loadingAmenities}
                showSearch
                allowClear
                optionFilterProp="label"
                options={amenities.map((item) => ({
                  value: item.id,
                  label: toSmartTitleCase(item.name),
                }))}
                className={`sw-form-select ${
                  getError("amenities") ? "sw-form-control-error" : ""
                }`}
                classNames={{
                  popup: {
                    root: "sw-form-select-dropdown",
                  },
                }}
                onChange={(selectedAmenities) => {
                  setFieldValue("amenities", selectedAmenities);
                }}
                onBlur={() =>
                  setTouched({
                    ...touched,
                    amenities: true,
                  })
                }
              />

              {typeof getError("amenities") === "string" && (
                <span className="sw-form-error">{errors.amenities}</span>
              )}

              <span className="sw-location-help">
                Select all facilities that are available to event visitors.
              </span>
            </div>
          </div>
        </div>

        {/* SELECTED AMENITIES */}

        {(values.amenities || []).length > 0 && (
          <div className="sw-location-amenities-summary">
            <AppstoreOutlined />

            <span>
              {values.amenities.length}{" "}
              {values.amenities.length === 1
                ? "amenity selected"
                : "amenities selected"}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
