"use client";

import {
  PictureOutlined,
  UploadOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";

import { Button, Upload, Switch, message } from "antd";

import dayjs from "dayjs";
import "@/styles/event/media.css";

const scheduleTypeOptions = {
  once: "One-time Event",
  recurring: "Recurring Event",
  irregular: "Irregular Event",
  permanent: "Permanent Event",
};

const frequencyOptions = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];

const MAX_IMAGE_SIZE = 1024 * 1024;

export const MediaOptions = ({
  values,
  errors,
  setFieldValue,
  setFormikState,
  getError,
  getBase64,
}) => {
  const medias = values.medias || [];

  const updateMedias = (updater) => {
    setFormikState((previous) => {
      const nextMedias = updater(previous.values.medias || []);
      const nextErrors = { ...previous.errors };
      delete nextErrors.medias;
      return {
        ...previous,
        values: { ...previous.values, medias: nextMedias },
        errors: nextErrors,
      };
    });
  };

  /* ==========================================
     UPLOAD FILE LIST
  ========================================== */

  const fileList = medias.map((item, index) => ({
    uid: item.uid,
    name: item.image_name || `Image ${index + 1}`,
    status: "done",
    url: `data:${item.content_type};base64,${item.image_base64}`,
    thumbUrl: `data:${item.content_type};base64,${item.image_base64}`,
    size: item.image_size,
    type: item.content_type,
  }));

  /* ==========================================
     VALIDATE IMAGE
  ========================================== */

  const validateImage = (file) => {
    if (!allowedImageTypes.includes(file.type)) {
      message.error(`${file.name}: Only JPG, PNG and WebP images are allowed.`);

      return false;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      message.error(`${file.name}: Image must not be more than 1 MB.`);

      return false;
    }

    if (file.size === 0) {
      message.error(`${file.name}: Image is empty.`);

      return false;
    }

    return true;
  };

  /* ==========================================
     HANDLE IMAGE UPLOAD
  ========================================== */

  const handleBeforeUpload = async (file) => {
    if (!validateImage(file)) {
      return Upload.LIST_IGNORE;
    }

    try {
      const base64 = await getBase64(file);

      const newMedia = {
        uid: file.uid,
        media_type_id: 1,
        media_type_name: "image",
        image_base64: base64,
        image_name: file.name,
        image_size: file.size,
        content_type: file.type,
        duration_seconds: null,
        sort_order: 0,
      };

      /*
       * Use a functional update because multiple
       * images may finish processing simultaneously.
       */

      updateMedias((previousMedias) => {
        const currentMedias = previousMedias || [];

        const exists = currentMedias.some((item) => item.uid === file.uid);

        if (exists) {
          return currentMedias;
        }

        return [...currentMedias, newMedia].map((item, index) => ({
          ...item,
          sort_order: index,
        }));
      });
    } catch {
      message.error(`Failed to process ${file.name}.`);

      return Upload.LIST_IGNORE;
    }

    /*
     * Prevent Ant Design from automatically
     * uploading the image to the server.
     */

    return false;
  };

  /* ==========================================
     REMOVE IMAGE
  ========================================== */

  const handleRemoveImage = (file) => {
    updateMedias((previousMedias) =>
      (previousMedias || [])
        .filter((item) => item.uid !== file.uid)
        .map((item, index) => ({
          ...item,
          sort_order: index,
        })),
    );

    return true;
  };

  /* ==========================================
     PREVIEW IMAGE
  ========================================== */

  const handlePreviewImage = (file) => {
    const imageUrl = file.url || file.thumbUrl;

    if (!imageUrl) {
      message.error("Image preview is unavailable.");

      return;
    }

    const previewWindow = window.open("", "_blank");

    if (!previewWindow) {
      message.warning("Please allow pop-ups to preview the image.");

      return;
    }

    previewWindow.opener = null;

    previewWindow.document.title = file.name || "Image Preview";

    previewWindow.document.body.style.margin = "0";

    previewWindow.document.body.style.background = "#0b1736";

    previewWindow.document.body.style.display = "flex";

    previewWindow.document.body.style.alignItems = "center";

    previewWindow.document.body.style.justifyContent = "center";

    previewWindow.document.body.style.minHeight = "100vh";

    const image = previewWindow.document.createElement("img");

    image.src = imageUrl;

    image.alt = file.name || "Event Image";

    image.style.maxWidth = "100%";

    image.style.maxHeight = "100vh";

    image.style.objectFit = "contain";

    previewWindow.document.body.appendChild(image);
  };

  /* ==========================================
     SET COVER IMAGE
  ========================================== */

  const handleSetCoverImage = (uid) => {
    updateMedias((previousMedias) => {
      const currentMedias = previousMedias || [];

      const selectedMedia = currentMedias.find((item) => item.uid === uid);

      if (!selectedMedia) {
        return currentMedias;
      }

      return [
        selectedMedia,
        ...currentMedias.filter((item) => item.uid !== uid),
      ].map((item, index) => ({
        ...item,
        sort_order: index,
      }));
    });
  };

  /* ==========================================
     EVENT SCHEDULE SUMMARY
  ========================================== */

  const getScheduleSummary = () => {
    const scheduleType = values.schedule_type || "once";

    const schedule = values.schedule || {};

    const occurrences = values.occurrences || [];

    switch (scheduleType) {
      case "once":
        return values.start_date
          ? dayjs(values.start_date).format("DD MMM YYYY, HH:mm")
          : "Not selected";

      case "recurring": {
        const frequency = frequencyOptions[schedule.frequency];

        if (!frequency) {
          return "Schedule not defined";
        }

        const interval = schedule.interval || 1;

        if (interval === 1) {
          return frequency;
        }

        const units = {
          daily: "days",
          weekly: "weeks",
          monthly: "months",
          yearly: "years",
        };

        return `Every ${interval} ${units[schedule.frequency] || "intervals"}`;
      }

      case "irregular":
        return `${occurrences.length} ${
          occurrences.length === 1 ? "occurrence" : "occurrences"
        }`;

      case "permanent":
        return values.end_date
          ? `Until ${dayjs(values.end_date).format("DD MMM YYYY")}`
          : "No expiration date";

      default:
        return "Not selected";
    }
  };

  /* ==========================================
     MEDIA VALIDATION ERROR
  ========================================== */

  const mediaError =
    typeof errors.medias === "string"
      ? errors.medias
      : Array.isArray(errors.medias)
        ? errors.medias
            .map((error, index) => {
              if (!error) return null;
              const detail =
                typeof error === "string"
                  ? error
                  : Object.values(error).find(
                      (value) => typeof value === "string",
                    );
              return detail ? `Image ${index + 1}: ${detail}` : null;
            })
            .filter(Boolean)
            .join("; ") || "Please check the uploaded images."
        : "Please check the uploaded images.";

  /* ==========================================
     RENDER
  ========================================== */

  return (
    <div className="sw-form-step">
      <div className="sw-form-step-header">
        <div className="sw-form-step-header-icon">
          <PictureOutlined />
        </div>

        <div>
          <h3>Media & Options</h3>

          <p>Add images and choose how the event should be presented.</p>
        </div>
      </div>

      <div className="sw-form-media-layout">
        {/* =====================================
            EVENT IMAGES
        ===================================== */}

        <div
          className={`sw-form-upload-card ${
            getError("medias") ? "sw-form-upload-card-error" : ""
          }`}
        >
          <div className="sw-form-upload-icon">
            <PictureOutlined />
          </div>

          <div className="sw-form-upload-content">
            <h4>
              Event Images
              <span className="sw-form-required">*</span>
            </h4>

            <p>
              Upload representative images for this listing. At least one image
              is required.
            </p>

            <Upload
              multiple
              accept="image/jpeg,image/png,image/webp"
              listType="picture"
              fileList={fileList}
              showUploadList={{
                showPreviewIcon: true,
                showRemoveIcon: true,
              }}
              beforeUpload={handleBeforeUpload}
              onRemove={handleRemoveImage}
              onPreview={handlePreviewImage}
              itemRender={(originNode, file) => {
                const isCover = medias[0]?.uid === file.uid;

                return (
                  <div
                    className={`sw-form-media-item ${
                      isCover ? "sw-form-media-item-cover" : ""
                    }`}
                  >
                    {originNode}

                    <div className="sw-form-media-item-actions">
                      {isCover ? (
                        <span className="sw-form-media-cover-label">
                          <CheckCircleOutlined />
                          Cover Image
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="sw-form-media-cover-button"
                          onClick={() => handleSetCoverImage(file.uid)}
                        >
                          Set as Cover
                        </button>
                      )}
                    </div>
                  </div>
                );
              }}
            >
              <Button
                htmlType="button"
                icon={<UploadOutlined />}
                className="sw-form-upload-button"
              >
                {medias.length > 0 ? "Add More Images" : "Choose Images"}
              </Button>
            </Upload>

            {/* IMAGE VALIDATION */}

            {getError("medias") && (
              <span className="sw-form-error">{mediaError}</span>
            )}

            <span className="sw-form-help">
              JPG, PNG or WebP. Maximum file size: 1 MB per image.
            </span>

            {/* IMAGE COUNT */}

            {medias.length > 0 && (
              <div className="sw-form-media-count">
                <PictureOutlined />

                <span>
                  {medias.length}{" "}
                  {medias.length === 1 ? "image selected" : "images selected"}
                </span>
              </div>
            )}

            {/* COVER IMAGE HELP */}

            {medias.length > 1 && (
              <span className="sw-form-help">
                Choose which image should appear as the main cover image of the
                event.
              </span>
            )}
          </div>
        </div>

        {/* =====================================
            FEATURED LISTING
        ===================================== */}

        <div className="sw-form-option-card">
          <div className="sw-form-option-icon">★</div>

          <div className="sw-form-option-content">
            <div>
              <h4>Featured Listing</h4>

              <p>Highlight this listing in featured areas of the platform.</p>
            </div>

            <Switch
              checked={values.is_featured}
              onChange={(checked) => setFieldValue("is_featured", checked)}
            />
          </div>
        </div>

        {/* =====================================
            SUMMARY
        ===================================== */}

        <div className="sw-form-summary-card">
          <div className="sw-form-summary-header">
            <CheckCircleOutlined />

            <div>
              <h4>Ready to create</h4>

              <p>
                {` Review the information you've entered before creating the
                listing.`}
              </p>
            </div>
          </div>

          <div className="sw-form-summary-grid">
            {/* TITLE */}

            <div>
              <span>Title</span>

              <strong>{values.title || "Not provided"}</strong>
            </div>

            {/* CATEGORY */}

            <div>
              <span>Category</span>

              <strong>{values.category_name || "Not selected"}</strong>
            </div>

            {/* SUB CATEGORY */}

            <div>
              <span>Sub Category</span>

              <strong>{values.sub_category_name || "Not selected"}</strong>
            </div>

            {/* EVENT TYPE */}

            <div>
              <span>Event Type</span>

              <strong>
                {scheduleTypeOptions[values.schedule_type || "once"] ||
                  "Not selected"}
              </strong>
            </div>

            {/* EVENT SCHEDULE */}

            <div>
              <span>Schedule</span>

              <strong>{getScheduleSummary()}</strong>
            </div>

            {/* VENUE TYPE */}

            <div>
              <span>Venue Type</span>

              <strong>{values.venue_type_name || "Not selected"}</strong>
            </div>

            {/* LOCATION */}

            <div>
              <span>Location</span>

              <strong>{values.address || "Not provided"}</strong>
            </div>

            {/* AMENITIES */}

            <div>
              <span>Amenities</span>

              <strong>{(values.amenities || []).length} selected</strong>
            </div>

            <div>
              <span>Admission</span>
              <strong>
                {values.pricing_mode === "free"
                  ? "Free entry"
                  : values.pricing_mode === "general"
                    ? `${values.currency} ${Number(values.prices?.[0]?.amount || 0).toLocaleString()}`
                    : values.pricing_mode === "tiered"
                      ? `${values.prices.length} pricing categories`
                      : "Not selected"}
              </strong>
            </div>

            {/* IMAGES */}

            <div>
              <span>Images</span>

              <strong>
                {medias.length} {medias.length === 1 ? "image" : "images"}
              </strong>
            </div>

            {/* FEATURED */}

            <div>
              <span>Featured Listing</span>

              <strong>{values.is_featured ? "Yes" : "No"}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
