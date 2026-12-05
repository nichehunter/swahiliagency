/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/static-components */
"use client";

import { useEffect, useState } from "react";

import { Button, Empty, Input, Skeleton, Tag, Tooltip } from "antd";

import {
  EditOutlined,
  SaveOutlined,
  CheckCircleFilled,
  PlusCircleOutlined,
  SearchOutlined,
  AppstoreOutlined,
  CarOutlined,
  WifiOutlined,
  CoffeeOutlined,
  SafetyCertificateOutlined,
  RestOutlined,
  MedicineBoxOutlined,
  ShoppingOutlined,
  CustomerServiceOutlined,
  EnvironmentOutlined,
  CheckOutlined,
  CloseOutlined,
} from "@ant-design/icons";

import { useConfirm } from "@/components/common/ConfirmProvider";
import { useLoading } from "@/components/common/LoadingProvider";
import { useNotify } from "@/components/common/NotificationProvider";

import {
  loadEventAmenity,
  patchEventAmenity,
} from "@/services/agent/eventService";

import { loadAmenityAll } from "@/services/agent/coreService";

import { toSmartTitleCase } from "@/lib/utils/char";

import "@/styles/event/amenitytab.css";

/* ==========================================
   AMENITY ICONS
========================================== */

const amenityIcons = {
  parking: CarOutlined,
  car: CarOutlined,
  wifi: WifiOutlined,
  "wi-fi": WifiOutlined,
  restaurant: CoffeeOutlined,
  food: CoffeeOutlined,
  cafe: CoffeeOutlined,
  security: SafetyCertificateOutlined,
  restrooms: RestOutlined,
  toilet: RestOutlined,
  "first-aid": MedicineBoxOutlined,
  medical: MedicineBoxOutlined,
  shopping: ShoppingOutlined,
  music: CustomerServiceOutlined,
  entertainment: CustomerServiceOutlined,
  location: EnvironmentOutlined,
};

const getAmenityIcon = (iconSlug) => {
  const slug = String(iconSlug || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");

  return amenityIcons[slug] || AppstoreOutlined;
};

/* ==========================================
   EXTRACT API ERRORS
========================================== */

const extractError = (data, path = "") => {
  if (typeof data === "string") {
    return [path ? `${path}: ${data}` : data];
  }

  if (Array.isArray(data)) {
    return data.flatMap((item, index) =>
      extractError(item, typeof item === "string" ? path : `${path}[${index}]`),
    );
  }

  if (data && typeof data === "object") {
    return Object.entries(data).flatMap(([key, value]) =>
      extractError(value, path ? `${path}.${key}` : key),
    );
  }

  return [];
};

/* ==========================================
   NORMALIZE AMENITIES
========================================== */

const normalizeAmenities = (response) => {
  const data = response?.data ?? response;

  const items = Array.isArray(data)
    ? data
    : data?.results || data?.amenities || [];

  return items.filter((item) => item && item.id != null);
};

/* ==========================================
   AMENITY TAB
========================================== */

export const AmenityTab = ({ dataId }) => {
  const [loadingData, setLoadingData] = useState(true);

  const [loadingOptions, setLoadingOptions] = useState(false);

  const [editingAmenity, setEditingAmenity] = useState(false);

  const [saving, setSaving] = useState(false);

  const [data, setData] = useState(null);

  const [availableAmenities, setAvailableAmenities] = useState([]);

  const [selectedAmenities, setSelectedAmenities] = useState([]);

  const [search, setSearch] = useState("");

  const [index, setIndex] = useState(0);

  const notify = useNotify();

  const confirm = useConfirm();

  const loading = useLoading();

  /* ==========================================
     LOAD ENTITY AMENITIES
  ========================================== */

  useEffect(() => {
    if (!dataId) {
      setLoadingData(false);
      setData(null);
      return;
    }

    let cancelled = false;

    const fetchData = async () => {
      setLoadingData(true);
      setEditingAmenity(false);
      setData(null);

      try {
        const response = await loadEventAmenity(dataId);

        if (cancelled) return;

        const result = response?.data ?? response;

        const amenities = normalizeAmenities(result);

        setData({
          ...result,
          amenities,
        });

        setSelectedAmenities(amenities.map((item) => item.id));
      } catch (error) {
        if (cancelled) return;

        const errors = extractError(error?.response?.data);

        notify.error(
          "Failed to Load Amenities",
          errors.join("\n") || error.message || "Something went wrong.",
        );
      } finally {
        if (!cancelled) {
          setLoadingData(false);
        }
      }
    };

    fetchData();

    return () => {
      cancelled = true;
    };
  }, [dataId, index, notify]);

  /* ==========================================
     ORIGINAL AMENITIES
  ========================================== */

  const originalAmenities = data?.amenities || [];

  const originalIds = originalAmenities.map((item) => item.id);

  const originalIdSet = new Set(originalIds);

  const selectedIdSet = new Set(selectedAmenities);

  /* ==========================================
     DETECT CHANGES
  ========================================== */

  const addedIds = selectedAmenities.filter((id) => !originalIdSet.has(id));

  const removedIds = originalIds.filter((id) => !selectedIdSet.has(id));

  const hasChanges = addedIds.length > 0 || removedIds.length > 0;

  /* ==========================================
     START EDITING
  ========================================== */

  const handleEdit = async () => {
    if (loadingOptions || saving) return;

    setLoadingOptions(true);

    try {
      const response = await loadAmenityAll();

      const amenities = normalizeAmenities(response);

      /*
       * Merge currently assigned amenities with
       * available amenities.
       *
       * This prevents existing selections from
       * disappearing if the master list does not
       * contain every assigned amenity.
       */

      const amenityMap = new Map();

      originalAmenities.forEach((item) => {
        amenityMap.set(item.id, item);
      });

      amenities.forEach((item) => {
        amenityMap.set(item.id, item);
      });

      const mergedAmenities = Array.from(amenityMap.values()).sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || "")),
      );

      setAvailableAmenities(mergedAmenities);

      setSelectedAmenities([...originalIds]);

      setSearch("");

      setEditingAmenity(true);
    } catch (error) {
      const errors = extractError(error?.response?.data);

      notify.error(
        "Failed to Load Available Amenities",
        errors.join("\n") ||
          error.message ||
          "Unable to load available amenities.",
      );
    } finally {
      setLoadingOptions(false);
    }
  };

  /* ==========================================
     CANCEL EDITING
  ========================================== */

  const handleCancel = () => {
    setSelectedAmenities([...originalIds]);

    setSearch("");

    setEditingAmenity(false);
  };

  /* ==========================================
     TOGGLE AMENITY
  ========================================== */

  const handleToggleAmenity = (amenityId) => {
    if (saving) return;

    setSelectedAmenities((previous) => {
      if (previous.includes(amenityId)) {
        return previous.filter((id) => id !== amenityId);
      }

      return [...previous, amenityId];
    });
  };

  /* ==========================================
     FILTER AMENITIES
  ========================================== */

  const filteredAmenities = availableAmenities.filter((item) => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) return true;

    return String(item.name || "")
      .toLowerCase()
      .includes(keyword);
  });

  /* ==========================================
     SELECT ALL VISIBLE AMENITIES
  ========================================== */

  const handleSelectAll = () => {
    const visibleIds = filteredAmenities.map((item) => item.id);

    setSelectedAmenities((previous) => [
      ...new Set([...previous, ...visibleIds]),
    ]);
  };

  /* ==========================================
     CLEAR ALL AMENITIES
  ========================================== */

  const handleClearAll = () => {
    setSelectedAmenities([]);
  };

  /* ==========================================
     SAVE AMENITIES
  ========================================== */

  const handleSave = () => {
    if (!hasChanges || saving) return;

    /*
     * IMPORTANT:
     *
     * Send the complete array of selected
     * amenity IDs.
     *
     * Do not send only added or removed IDs.
     */

    const payload = {
      amenities: [...selectedAmenities],
    };

    confirm({
      title: "Update Event Amenities?",

      content:
        selectedAmenities.length === 0
          ? "All assigned amenities will be removed from this event. Are you sure you want to continue?"
          : `This event will have ${selectedAmenities.length} selected amenities. ${addedIds.length} will be added and ${removedIds.length} will be removed.`,

      type: "success",

      okText: "Yes, Update",

      cancelText: "No, Cancel",

      onOk: async () => {
        setSaving(true);

        try {
          await loading.run(async () => {
            await patchEventAmenity(dataId, payload);
          }, "Updating event amenities...");

          setEditingAmenity(false);

          setSearch("");

          setIndex((previous) => previous + 1);

          notify.success(
            "Amenities Updated Successfully",
            "The event amenities have been updated.",
          );
        } catch (error) {
          const errors = extractError(error?.response?.data);

          notify.error(
            "Failed to Update Amenities",
            errors.join("\n") || error.message || "Something went wrong.",
          );
        } finally {
          setSaving(false);
        }
      },
    });
  };

  /* ==========================================
     DISPLAY ASSIGNED AMENITIES
  ========================================== */

  const renderAmenities = () => {
    if (!originalAmenities.length) {
      return (
        <div className="sw-amenity-empty">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <div>
                <h4>No Amenities Assigned</h4>

                <p>This event does not have any assigned amenities.</p>
              </div>
            }
          >
            <Button
              type="primary"
              icon={<PlusCircleOutlined />}
              loading={loadingOptions}
              className="sw-details-save-action"
              onClick={handleEdit}
            >
              Add Amenities
            </Button>
          </Empty>
        </div>
      );
    }

    return (
      <div className="sw-amenity-content">
        <div className="sw-amenity-summary">
          <div>
            <h3>Available Amenities</h3>

            <p>Facilities and services available at this event</p>
          </div>

          <span className="sw-amenity-count">
            {originalAmenities.length} Amenities
          </span>
        </div>

        <div className="sw-amenity-grid">
          {originalAmenities.map((item) => (
            <AmenityCard key={item.id} item={item} selected />
          ))}
        </div>
      </div>
    );
  };

  /* ==========================================
     DISPLAY AMENITY EDITOR
  ========================================== */

  const renderAmenityEditor = () => (
    <div className="sw-amenity-editor">
      <div className="sw-amenity-editor-header">
        <div>
          <h3>Select Amenities</h3>

          <p>Select the facilities and services available at this event.</p>
        </div>

        <span className="sw-amenity-count">
          {selectedAmenities.length} Selected
        </span>
      </div>

      {/* SEARCH AND SELECTION ACTIONS */}

      <div className="sw-amenity-toolbar">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search amenities..."
          value={search}
          disabled={saving}
          className="sw-amenity-search"
          onChange={(event) => setSearch(event.target.value)}
        />

        <div className="sw-amenity-toolbar-actions">
          <Button
            type="text"
            icon={<CheckOutlined />}
            disabled={saving || !filteredAmenities.length}
            onClick={handleSelectAll}
          >
            {search.trim() ? "Select Visible" : "Select All"}
          </Button>

          <Button
            type="text"
            icon={<CloseOutlined />}
            disabled={saving || !selectedAmenities.length}
            onClick={handleClearAll}
          >
            Clear All
          </Button>
        </div>
      </div>

      {/* CHANGE SUMMARY */}

      {hasChanges && (
        <div className="sw-amenity-changes">
          <span className="sw-amenity-changes-label">Unsaved Changes</span>

          {addedIds.length > 0 && (
            <Tag color="green">+{addedIds.length} Added</Tag>
          )}

          {removedIds.length > 0 && (
            <Tag color="red">-{removedIds.length} Removed</Tag>
          )}
        </div>
      )}

      {/* AMENITY SELECTION GRID */}

      {filteredAmenities.length ? (
        <div className="sw-amenity-grid">
          {filteredAmenities.map((item) => (
            <AmenityCard
              key={item.id}
              item={item}
              editable
              selected={selectedIdSet.has(item.id)}
              added={addedIds.includes(item.id)}
              removed={removedIds.includes(item.id)}
              disabled={saving}
              onClick={() => handleToggleAmenity(item.id)}
            />
          ))}
        </div>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            search.trim()
              ? "No matching amenities found"
              : "No available amenities found"
          }
        />
      )}

      <div className="sw-amenity-editor-footer">
        <span>Click an amenity to select or remove it.</span>

        <strong>{selectedAmenities.length} selected</strong>
      </div>
    </div>
  );

  /* ==========================================
     LOADING STATE
  ========================================== */

  if (loadingData) {
    return <AmenitySkeleton />;
  }

  if (!data) {
    return <Empty description="Amenities unavailable" />;
  }

  /* ==========================================
     RENDER
  ========================================== */

  return (
    <div className="sw-details-content">
      <section className="sw-details-card">
        <div className="sw-details-card-header">
          <div>
            <h2>Amenities</h2>

            <p>Manage available facilities and services</p>
          </div>

          {!editingAmenity ? (
            <Button
              type="text"
              icon={<EditOutlined />}
              loading={loadingOptions}
              className="sw-details-card-action"
              onClick={handleEdit}
            >
              Edit
            </Button>
          ) : (
            <div className="sw-details-edit-actions">
              <Button
                type="text"
                className="sw-details-cancel-action"
                disabled={saving}
                onClick={handleCancel}
              >
                Cancel
              </Button>

              <Button
                type="primary"
                icon={<SaveOutlined />}
                className="sw-details-save-action"
                loading={saving}
                disabled={!hasChanges}
                onClick={handleSave}
              >
                Save
              </Button>
            </div>
          )}
        </div>

        <div className="sw-details-card-body">
          {editingAmenity ? renderAmenityEditor() : renderAmenities()}
        </div>
      </section>
    </div>
  );
};

/* ==========================================
   AMENITY CARD
========================================== */

const AmenityCard = ({
  item,
  editable = false,
  selected = false,
  added = false,
  removed = false,
  disabled = false,
  onClick,
}) => {
  const name = toSmartTitleCase(item.name || "Amenity");

  const iconSlug = item.icon_slug?.trim() || "bi-grid";

  const className = [
    "sw-amenity-card",
    editable ? "sw-amenity-card--editable" : "sw-amenity-card--readonly",
    selected ? "sw-amenity-card--selected" : "",
    added ? "sw-amenity-card--added" : "",
    removed ? "sw-amenity-card--removed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      {editable && (
        <div className="sw-amenity-card-selection">
          {selected ? (
            <CheckCircleFilled />
          ) : (
            <span className="sw-amenity-selection-circle" />
          )}
        </div>
      )}

      <div className="sw-amenity-card-icon">
        <i className={`bi ${iconSlug}`} aria-hidden="true" />
      </div>

      <span className="sw-amenity-card-name">{name}</span>

      {editable && added && (
        <span className="sw-amenity-card-status sw-amenity-card-status--added">
          Added
        </span>
      )}

      {editable && removed && (
        <span className="sw-amenity-card-status sw-amenity-card-status--removed">
          Removed
        </span>
      )}
    </>
  );

  return (
    <Tooltip title={name}>
      {editable ? (
        <button
          type="button"
          className={className}
          disabled={disabled}
          aria-pressed={selected}
          onClick={onClick}
        >
          {content}
        </button>
      ) : (
        <div className={className}>{content}</div>
      )}
    </Tooltip>
  );
};

/* ==========================================
   AMENITY SKELETON
========================================== */

const AmenitySkeleton = () => (
  <div className="sw-details-content">
    <section className="sw-details-card">
      <div className="sw-details-card-header">
        <div>
          <Skeleton.Input active size="small" style={{ width: 120 }} />

          <div style={{ marginTop: 8 }}>
            <Skeleton.Input active size="small" style={{ width: 240 }} />
          </div>
        </div>

        <Skeleton.Button active size="small" />
      </div>

      <div className="sw-details-card-body">
        <div className="sw-amenity-grid">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              className="sw-amenity-card sw-amenity-skeleton-card"
              key={index}
            >
              <Skeleton.Avatar active shape="square" size={40} />

              <Skeleton.Input active size="small" style={{ width: 75 }} />
            </div>
          ))}
        </div>
      </div>
    </section>
  </div>
);
