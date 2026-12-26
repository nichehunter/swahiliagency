/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useCallback, useEffect, useState } from "react";

import {
  Alert,
  Button,
  Empty,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Skeleton,
  Space,
  Tag,
} from "antd";

import {
  PlusOutlined,
  EditOutlined,
  TagsOutlined,
  DeleteOutlined,
  LockOutlined,
  GiftOutlined,
  WalletOutlined,
  CheckCircleOutlined,
  SaveOutlined,
  InfoCircleOutlined,
  AppstoreOutlined,
} from "@ant-design/icons";

import {
  loadEventPricing,
  patchEventPricing,
} from "@/services/agent/eventService";

import { useNotify } from "@/components/common/NotificationProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";

import { toSmartTitleCase, toSentenceCase } from "@/lib/utils/char";

import "@/styles/event/tickets.css";

const { TextArea } = Input;

// =========================================================
// PRICING MODES
// =========================================================

const pricingModes = [
  {
    value: "free",
    label: "Free Admission",
    description: "Visitors attend without paying an entry fee.",
    icon: <GiftOutlined />,
  },
  {
    value: "general",
    label: "General Admission",
    description: "One admission price for all visitors.",
    icon: <TagsOutlined />,
  },
  {
    value: "tiered",
    label: "Tiered Pricing",
    description: "Multiple admission categories and prices.",
    icon: <AppstoreOutlined />,
  },
];

// =========================================================
// CURRENCIES
// =========================================================

const currencies = [
  {
    value: "TZS",
    label: "TZS - Tanzanian Shilling",
  },
  {
    value: "USD",
    label: "USD - US Dollar",
  },
  {
    value: "EUR",
    label: "EUR - Euro",
  },
];

// =========================================================
// HELPERS
// =========================================================

const createPrice = (name = "") => ({
  name,
  amount: null,
  description: "",
  sort_order: 0,
});

const getPricingLabel = (mode) =>
  pricingModes.find((item) => item.value === mode)?.label || "Not configured";

const formatAmount = (amount, currency = "TZS") => {
  const value = Number(amount);

  if (!Number.isFinite(value)) return "-";

  return `${currency} ${value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
};

const normalizePrices = (prices = []) =>
  [...prices]
    .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0))
    .map((item, index) => ({
      ...item,
      name: item.name || "",
      amount: item.amount ?? null,
      description: item.description || "",
      sort_order: index,
    }));

const getErrorMessage = (error) => {
  const responseData = error?.response?.data;

  if (typeof responseData === "string") {
    return responseData;
  }

  if (typeof responseData?.error === "string") {
    return responseData.error;
  }

  if (typeof responseData?.detail === "string") {
    return responseData.detail;
  }

  if (typeof responseData?.message === "string") {
    return responseData.message;
  }

  const findError = (value) => {
    if (typeof value === "string") return value;

    if (Array.isArray(value)) {
      for (const item of value) {
        const result = findError(item);

        if (result) return result;
      }
    }

    if (value && typeof value === "object") {
      for (const item of Object.values(value)) {
        const result = findError(item);

        if (result) return result;
      }
    }

    return null;
  };

  return findError(responseData) || "Something went wrong. Please try again.";
};

// =========================================================
// VALIDATE PRICING
// =========================================================

const validatePricing = (values) => {
  const errors = {};

  const mode = values.pricing_mode;
  const prices = values.prices || [];

  if (!["free", "general", "tiered"].includes(mode)) {
    errors.pricing_mode = "Select a pricing mode.";
    return errors;
  }

  if (mode === "free") {
    return errors;
  }

  if (!currencies.some((item) => item.value === values.currency)) {
    errors.currency = "Select a valid currency.";
  }

  if (mode === "general" && prices.length !== 1) {
    errors.prices = "General admission requires one price.";
  }

  if (mode === "tiered" && prices.length < 2) {
    errors.prices =
      "Tiered pricing requires at least two admission categories.";
  }

  const names = new Set();

  prices.forEach((item, index) => {
    const name = String(item.name || "").trim();

    const amount = item.amount;

    const numericAmount = Number(amount);

    if (!name) {
      errors[`prices.${index}.name`] = "Enter an admission category name.";
    } else if (name.length > 100) {
      errors[`prices.${index}.name`] = "Name must not exceed 100 characters.";
    } else if (names.has(name.toLowerCase())) {
      errors[`prices.${index}.name`] = "This category name already exists.";
    }

    names.add(name.toLowerCase());

    if (
      amount === null ||
      amount === undefined ||
      String(amount).trim() === "" ||
      !Number.isFinite(numericAmount)
    ) {
      errors[`prices.${index}.amount`] = "Enter an admission amount.";
    } else if (numericAmount < 0) {
      errors[`prices.${index}.amount`] = "Amount cannot be negative.";
    } else if (!/^\d+(\.\d{1,2})?$/.test(String(amount))) {
      errors[`prices.${index}.amount`] =
        "Enter a valid amount with up to two decimal places.";
    } else if (mode === "general" && numericAmount <= 0) {
      errors[`prices.${index}.amount`] =
        "General admission must be greater than zero.";
    }
  });

  if (mode === "tiered" && !prices.some((item) => Number(item.amount) > 0)) {
    errors.prices = "At least one admission category must have a paid price.";
  }

  return errors;
};

// =========================================================
// PREPARE BACKEND PAYLOAD
// =========================================================

const preparePayload = (values) => ({
  pricing_mode: values.pricing_mode,

  currency: values.currency || "TZS",

  prices:
    values.pricing_mode === "free"
      ? []
      : (values.prices || []).map((item, index) => ({
          name: String(item.name || "").trim(),
          amount: Number(item.amount).toFixed(2),
          description: String(item.description || "").trim(),
          sort_order: index,
        })),
});

// =========================================================
// MAIN COMPONENT
// =========================================================

export const TicketsTab = ({ dataId }) => {
  const [data, setData] = useState(null);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [loadError, setLoadError] = useState("");

  const [pricingModalOpen, setPricingModalOpen] = useState(false);

  const [priceModalOpen, setPriceModalOpen] = useState(false);

  const [editingIndex, setEditingIndex] = useState(null);

  const [formValues, setFormValues] = useState({
    pricing_mode: "",
    currency: "TZS",
    prices: [],
  });

  const [priceValues, setPriceValues] = useState(createPrice());

  const [errors, setErrors] = useState({});

  const [priceErrors, setPriceErrors] = useState({});

  const notify = useNotify();

  const confirm = useConfirm();

  const pricingMode = data?.pricing_mode;

  const currency = data?.currency || "TZS";

  const prices = normalizePrices(data?.prices || []);

  // Pricing is editable unless the event has expired.
  const isExpired = data?.is_expired === true;
  const canEdit = !!data && !isExpired;

  // =======================================================
  // LOAD EVENT PRICING
  // =======================================================

  const fetchPricing = useCallback(async () => {
    if (!dataId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError("");

    try {
      const response = await loadEventPricing(dataId);

      setData(response);
    } catch (error) {
      setLoadError(getErrorMessage(error));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [dataId]);

  useEffect(() => {
    fetchPricing();
  }, [fetchPricing]);

  // =======================================================
  // SAVE PRICING
  // =======================================================

  const savePricing = async (values) => {
    if (!canEdit || saving) return false;

    setSaving(true);

    try {
      const payload = preparePayload(values);

      await patchEventPricing(dataId, payload);

      notify.success(
        "Pricing updated",
        "Event admission pricing has been updated successfully.",
      );

      await fetchPricing();

      return true;
    } catch (error) {
      notify.error("Failed to update pricing", getErrorMessage(error));

      // Refresh permissions and expiry status if the event
      // changed while the editing modal was open.
      if ([400, 403, 409].includes(error?.response?.status)) {
        await fetchPricing();
      }

      return false;
    } finally {
      setSaving(false);
    }
  };

  // =======================================================
  // OPEN PRICING SETTINGS
  // =======================================================

  const handleOpenPricing = () => {
    if (!canEdit) return;

    setErrors({});

    setFormValues({
      pricing_mode: pricingMode,
      currency,
      prices: normalizePrices(prices),
    });

    setPricingModalOpen(true);
  };

  // =======================================================
  // CHANGE PRICING MODE
  // =======================================================

  const handleModeChange = (mode) => {
    setErrors({});

    setFormValues((previous) => {
      if (previous.pricing_mode === mode) {
        return previous;
      }

      let nextPrices = [];

      if (mode === "general") {
        nextPrices = [
          {
            ...createPrice("General Admission"),
            amount:
              previous.pricing_mode === "general"
                ? (previous.prices[0]?.amount ?? null)
                : null,
          },
        ];
      }

      if (mode === "tiered") {
        nextPrices = [
          {
            ...createPrice("Economy"),
            sort_order: 0,
          },
          {
            ...createPrice("VIP"),
            sort_order: 1,
          },
        ];
      }

      return {
        ...previous,
        pricing_mode: mode,
        prices: nextPrices,
      };
    });
  };

  // =======================================================
  // UPDATE FORM FIELD
  // =======================================================

  const updateFormField = (field, value) => {
    setFormValues((previous) => ({
      ...previous,
      [field]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [field]: undefined,
    }));
  };

  // =======================================================
  // UPDATE PRICE IN SETTINGS MODAL
  // =======================================================

  const updateFormPrice = (index, field, value) => {
    setFormValues((previous) => ({
      ...previous,

      prices: previous.prices.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [field]: value,
            }
          : item,
      ),
    }));

    setErrors((previous) => ({
      ...previous,
      [`prices.${index}.${field}`]: undefined,
      prices: undefined,
    }));
  };

  // =======================================================
  // ADD PRICE IN SETTINGS MODAL
  // =======================================================

  const handleAddFormPrice = () => {
    setFormValues((previous) => ({
      ...previous,

      prices: [
        ...previous.prices,
        {
          ...createPrice(),
          sort_order: previous.prices.length,
        },
      ],
    }));

    setErrors({});
  };

  // =======================================================
  // REMOVE PRICE IN SETTINGS MODAL
  // =======================================================

  const handleRemoveFormPrice = (index) => {
    if (formValues.prices.length <= 2) return;

    setFormValues((previous) => ({
      ...previous,

      prices: previous.prices
        .filter((_, itemIndex) => itemIndex !== index)
        .map((item, itemIndex) => ({
          ...item,
          sort_order: itemIndex,
        })),
    }));

    setErrors({});
  };

  // =======================================================
  // SAVE PRICING SETTINGS
  // =======================================================

  const handleSaveSettings = async () => {
    const validationErrors = validatePricing(formValues);

    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const submit = async () => {
      const success = await savePricing(formValues);

      if (success) {
        setPricingModalOpen(false);
      }
    };

    if (
      formValues.pricing_mode !== pricingMode ||
      formValues.currency !== currency
    ) {
      confirm({
        title: "Update Event Pricing?",

        content:
          "Changing the pricing mode or currency will update the existing admission pricing. Are you sure you want to continue?",

        type: "warning",

        okText: "Yes, Update",

        cancelText: "Cancel",

        onOk: submit,
      });

      return;
    }

    await submit();
  };

  // =======================================================
  // OPEN ADD PRICE MODAL
  // =======================================================

  const handleOpenAddPrice = () => {
    if (!canEdit || pricingMode !== "tiered") return;

    setEditingIndex(null);

    setPriceValues({
      ...createPrice(),
      sort_order: prices.length,
    });

    setPriceErrors({});

    setPriceModalOpen(true);
  };

  // =======================================================
  // OPEN EDIT PRICE MODAL
  // =======================================================

  const handleOpenEditPrice = (index) => {
    if (!canEdit) return;

    const selectedPrice = prices[index];

    if (!selectedPrice) return;

    setEditingIndex(index);

    setPriceValues({
      ...selectedPrice,
    });

    setPriceErrors({});

    setPriceModalOpen(true);
  };

  // =======================================================
  // UPDATE INDIVIDUAL PRICE FIELD
  // =======================================================

  const updatePriceField = (field, value) => {
    setPriceValues((previous) => ({
      ...previous,
      [field]: value,
    }));

    setPriceErrors((previous) => ({
      ...previous,
      [field]: undefined,
      general: undefined,
    }));
  };

  // =======================================================
  // SAVE INDIVIDUAL PRICE
  // =======================================================

  const handleSavePrice = async () => {
    if (!canEdit) return;

    const isAdding = editingIndex === null;

    if (isAdding && pricingMode !== "tiered") return;

    const index = isAdding ? prices.length : editingIndex;

    const updatedPrices = isAdding
      ? [...prices, priceValues]
      : prices.map((item, itemIndex) =>
          itemIndex === editingIndex
            ? {
                ...item,
                ...priceValues,
              }
            : item,
        );

    const values = {
      pricing_mode: pricingMode,
      currency,
      prices: updatedPrices,
    };

    const validationErrors = validatePricing(values);

    if (Object.keys(validationErrors).length > 0) {
      setPriceErrors({
        name: validationErrors[`prices.${index}.name`],

        amount: validationErrors[`prices.${index}.amount`],

        general: validationErrors.prices || Object.values(validationErrors)[0],
      });

      return;
    }

    const success = await savePricing(values);

    if (success) {
      setPriceModalOpen(false);
    }
  };

  // =======================================================
  // DELETE INDIVIDUAL PRICE
  // =======================================================

  const handleDeletePrice = (index) => {
    if (!canEdit || pricingMode !== "tiered") return;

    if (prices.length <= 2) {
      notify.error(
        "Cannot remove category",
        "Tiered pricing requires at least two admission categories.",
      );

      return;
    }

    const selectedPrice = prices[index];

    if (!selectedPrice) return;

    const updatedPrices = prices.filter((_, itemIndex) => itemIndex !== index);

    const values = {
      pricing_mode: pricingMode,
      currency,
      prices: updatedPrices,
    };

    const validationErrors = validatePricing(values);

    if (Object.keys(validationErrors).length > 0) {
      notify.error(
        "Cannot remove category",
        Object.values(validationErrors)[0],
      );

      return;
    }

    confirm({
      title: "Remove Admission Category?",

      content: `Are you sure you want to remove ${toSmartTitleCase(
        selectedPrice.name,
      )} from this event?`,

      type: "warning",

      okText: "Yes, Remove",

      cancelText: "Cancel",

      onOk: async () => {
        await savePricing(values);
      },
    });
  };

  // =======================================================
  // FIELD ERROR
  // =======================================================

  const renderError = (error) => {
    if (!error) return null;

    return <span className="sw-form-error">{error}</span>;
  };

  // =======================================================
  // LOADING STATE
  // =======================================================

  if (loading && !data) {
    return (
      <div className="sw-details-content">
        <section className="sw-details-card">
          <div className="sw-ticket-card-body">
            <Skeleton active paragraph={{ rows: 5 }} />
          </div>
        </section>
      </div>
    );
  }

  // =======================================================
  // ERROR STATE
  // =======================================================

  if (loadError) {
    return (
      <div className="sw-details-content">
        <section className="sw-details-card">
          <div className="sw-ticket-card-body">
            <Alert
              type="error"
              showIcon
              title="Failed to load event pricing"
              description={loadError}
              action={
                <Button size="small" onClick={fetchPricing} loading={loading}>
                  Retry
                </Button>
              }
            />
          </div>
        </section>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="sw-details-content">
        <section className="sw-details-card">
          <div className="sw-ticket-card-body">
            <Empty description="No pricing information available" />
          </div>
        </section>
      </div>
    );
  }

  // =======================================================
  // RENDER
  // =======================================================

  return (
    <>
      <div className="sw-details-content">
        <section className="sw-details-card">
          {/* HEADER */}

          <div className="sw-details-card-header">
            <div>
              <h2>Pricing & Admission</h2>

              <p>Manage event admission categories and prices.</p>
            </div>

            {canEdit && (
              <Button
                type="primary"
                icon={<EditOutlined />}
                className="sw-details-save-action"
                onClick={handleOpenPricing}
                disabled={saving || loading}
              >
                Edit Pricing
              </Button>
            )}
          </div>

          <div className="sw-ticket-card-body">
            {/* READ ONLY NOTICE */}

            {isExpired && (
              <div className="sw-ticket-readonly">
                <LockOutlined />

                <div>
                  <strong>Pricing is read-only</strong>

                  <span>
                    This event has expired. Admission pricing can no longer be
                    updated.
                  </span>
                </div>
              </div>
            )}

            {/* PRICING SUMMARY */}

            <div className="sw-ticket-summary">
              <div className="sw-ticket-summary-item">
                <span>Pricing Mode</span>

                <strong>{getPricingLabel(pricingMode)}</strong>
              </div>

              <div className="sw-ticket-summary-item">
                <span>Currency</span>

                <strong>{pricingMode === "free" ? "-" : currency}</strong>
              </div>

              <div className="sw-ticket-summary-item">
                <span>Admission Categories</span>

                <strong>{pricingMode === "free" ? 0 : prices.length}</strong>
              </div>
            </div>

            {/* FREE ADMISSION */}

            {pricingMode === "free" ? (
              <div className="sw-ticket-free-card">
                <div className="sw-ticket-free-icon">
                  <GiftOutlined />
                </div>

                <div>
                  <h4>Free Admission</h4>

                  <p>
                    Visitors can attend this event without paying an admission
                    fee.
                  </p>

                  <Tag color="green">
                    <CheckCircleOutlined /> Free Entry
                  </Tag>
                </div>
              </div>
            ) : (
              <>
                {/* ADMISSION CATEGORY HEADER */}

                <div className="sw-ticket-list-header">
                  <div>
                    <h4>Admission Categories</h4>

                    <p>
                      {pricingMode === "general"
                        ? "One admission price applies to all visitors."
                        : "Manage the available admission categories."}
                    </p>
                  </div>

                  {canEdit && pricingMode === "tiered" && (
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      className="sw-details-save-action"
                      onClick={handleOpenAddPrice}
                      disabled={saving || loading}
                    >
                      Add Price
                    </Button>
                  )}
                </div>

                {/* PRICING LIST */}

                {prices.length === 0 ? (
                  <Empty description="No admission prices available" />
                ) : (
                  <div className="sw-details-ticket-list">
                    {prices.map((item, index) => (
                      <div
                        className="sw-details-ticket sw-ticket-price-row"
                        key={item.id ?? index}
                      >
                        <div className="sw-details-ticket-icon">
                          <TagsOutlined />
                        </div>

                        <div className="sw-details-ticket-content">
                          <strong>{toSmartTitleCase(item.name)}</strong>

                          <span>
                            {item.description
                              ? toSentenceCase(item.description)
                              : "Event admission"}
                          </span>
                        </div>

                        <div className="sw-details-ticket-price">
                          <span>Price</span>

                          <strong>
                            {Number(item.amount) === 0
                              ? "Free"
                              : formatAmount(item.amount, currency)}
                          </strong>
                        </div>

                        {canEdit && (
                          <div className="sw-ticket-actions">
                            <Button
                              type="text"
                              icon={<EditOutlined />}
                              title="Edit price"
                              aria-label="Edit price"
                              className="sw-details-ticket-action"
                              onClick={() => handleOpenEditPrice(index)}
                              disabled={saving || loading}
                            />

                            {pricingMode === "tiered" && (
                              <Button
                                type="text"
                                danger
                                icon={<DeleteOutlined />}
                                title={
                                  prices.length <= 2
                                    ? "At least two categories are required"
                                    : "Remove category"
                                }
                                aria-label="Remove category"
                                disabled={
                                  prices.length <= 2 || saving || loading
                                }
                                onClick={() => handleDeletePrice(index)}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {/* ===================================================
          EDIT PRICING SETTINGS MODAL
      =================================================== */}

      <Modal
        open={pricingModalOpen}
        title={
          <div className="sw-ticket-modal-title">
            <WalletOutlined />

            <span>Edit Event Pricing</span>
          </div>
        }
        width={720}
        centered
        destroyOnHidden
        className="sw-ticket-modal"
        mask={{ closable: !saving }}
        keyboard={!saving}
        closable={!saving}
        onCancel={() => {
          if (!saving) setPricingModalOpen(false);
        }}
        footer={[
          <Button
            key="cancel"
            disabled={saving}
            onClick={() => setPricingModalOpen(false)}
          >
            Cancel
          </Button>,

          <Button
            key="save"
            type="primary"
            icon={<SaveOutlined />}
            loading={saving}
            disabled={!canEdit || loading}
            className="sw-ticket-save-button"
            onClick={handleSaveSettings}
          >
            Save Changes
          </Button>,
        ]}
      >
        <div className="sw-ticket-modal-body">
          {/* PRICING MODE */}

          <div className="sw-form-field">
            <label>
              Admission Type
              <span>*</span>
            </label>

            <Radio.Group
              value={formValues.pricing_mode}
              onChange={(event) => handleModeChange(event.target.value)}
              disabled={saving || !canEdit}
              className="sw-ticket-mode-grid"
            >
              {pricingModes.map((item) => (
                <Radio
                  key={item.value}
                  value={item.value}
                  className={`sw-ticket-mode-card ${
                    formValues.pricing_mode === item.value ? "active" : ""
                  }`}
                >
                  <div className="sw-ticket-mode-content">
                    <div className="sw-ticket-mode-icon">{item.icon}</div>

                    <strong>{item.label}</strong>

                    <small>{item.description}</small>
                  </div>
                </Radio>
              ))}
            </Radio.Group>

            {renderError(errors.pricing_mode)}
          </div>

          {/* FREE ADMISSION NOTICE */}

          {formValues.pricing_mode === "free" && (
            <div className="sw-ticket-information">
              <InfoCircleOutlined />

              <span>
                This event will be available to all visitors without an
                admission fee.
              </span>
            </div>
          )}

          {/* PAID PRICING */}

          {["general", "tiered"].includes(formValues.pricing_mode) && (
            <>
              {/* CURRENCY */}

              <div className="sw-form-field">
                <label>
                  Currency
                  <span>*</span>
                </label>

                <Select
                  value={formValues.currency}
                  options={currencies}
                  className="sw-form-select"
                  disabled={saving || !canEdit}
                  status={errors.currency ? "error" : undefined}
                  onChange={(value) => updateFormField("currency", value)}
                />

                {renderError(errors.currency)}
              </div>

              {/* PRICE FORM HEADER */}

              <div className="sw-ticket-list-header">
                <div>
                  <h4>
                    {formValues.pricing_mode === "general"
                      ? "General Admission"
                      : "Admission Categories"}
                  </h4>
                </div>

                {formValues.pricing_mode === "tiered" && (
                  <Button
                    icon={<PlusOutlined />}
                    disabled={saving || !canEdit}
                    onClick={handleAddFormPrice}
                  >
                    Add Price
                  </Button>
                )}
              </div>

              {renderError(errors.prices)}

              {/* PRICE FORM LIST */}

              {formValues.prices.map((item, index) => (
                <div key={index} className="sw-ticket-form-card">
                  <div className="sw-ticket-form-card-header">
                    <strong>
                      {formValues.pricing_mode === "general"
                        ? "General Admission"
                        : `Category ${index + 1}`}
                    </strong>

                    {formValues.pricing_mode === "tiered" && (
                      <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        aria-label="Remove category"
                        disabled={
                          saving || !canEdit || formValues.prices.length <= 2
                        }
                        onClick={() => handleRemoveFormPrice(index)}
                      />
                    )}
                  </div>

                  <div className="row">
                    <div className="col-md-6 col-12">
                      <div className="sw-form-field">
                        <label>
                          Category Name
                          <span>*</span>
                        </label>

                        <Input
                          value={item.name}
                          maxLength={100}
                          placeholder="e.g. Economy, VIP"
                          className="sw-form-control"
                          disabled={saving || !canEdit}
                          status={
                            errors[`prices.${index}.name`] ? "error" : undefined
                          }
                          onChange={(event) =>
                            updateFormPrice(index, "name", event.target.value)
                          }
                          onBlur={() =>
                            updateFormPrice(
                              index,
                              "name",
                              toSmartTitleCase(item.name || ""),
                            )
                          }
                        />

                        {renderError(errors[`prices.${index}.name`])}
                      </div>
                    </div>

                    <div className="col-md-6 col-12">
                      <div className="sw-form-field">
                        <label>
                          Amount
                          <span>*</span>
                        </label>

                        <Space.Compact block>
                          <span className="sw-ticket-currency-addon">
                            {formValues.currency}
                          </span>

                          <InputNumber
                            value={item.amount}
                            stringMode
                            min={0}
                            precision={2}
                            controls={false}
                            placeholder="Enter amount"
                            className="sw-form-control"
                            style={{ width: "100%" }}
                            disabled={saving || !canEdit}
                            status={
                              errors[`prices.${index}.amount`]
                                ? "error"
                                : undefined
                            }
                            onChange={(value) =>
                              updateFormPrice(index, "amount", value)
                            }
                          />
                        </Space.Compact>

                        {renderError(errors[`prices.${index}.amount`])}
                      </div>
                    </div>
                  </div>

                  <div className="sw-form-field mt-3">
                    <label>Description</label>

                    <TextArea
                      value={item.description}
                      rows={2}
                      placeholder="Describe admission benefits or conditions"
                      className="sw-form-control sw-form-control-textarea"
                      disabled={saving || !canEdit}
                      onChange={(event) =>
                        updateFormPrice(
                          index,
                          "description",
                          event.target.value,
                        )
                      }
                      onBlur={() =>
                        updateFormPrice(
                          index,
                          "description",
                          toSentenceCase(item.description || ""),
                        )
                      }
                    />
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </Modal>

      {/* ===================================================
          ADD / EDIT INDIVIDUAL PRICE MODAL
      =================================================== */}

      <Modal
        open={priceModalOpen}
        title={
          <div className="sw-ticket-modal-title">
            <TagsOutlined />

            <span>
              {editingIndex === null
                ? "Add Admission Price"
                : "Edit Admission Price"}
            </span>
          </div>
        }
        width={480}
        centered
        destroyOnHidden
        className="sw-ticket-modal"
        mask={{ closable: !saving }}
        keyboard={!saving}
        closable={!saving}
        onCancel={() => {
          if (!saving) setPriceModalOpen(false);
        }}
        footer={[
          <Button
            key="cancel"
            disabled={saving}
            onClick={() => setPriceModalOpen(false)}
          >
            Cancel
          </Button>,

          <Button
            key="save"
            type="primary"
            icon={<SaveOutlined />}
            loading={saving}
            disabled={!canEdit || loading}
            className="sw-ticket-save-button"
            onClick={handleSavePrice}
          >
            {editingIndex === null ? "Add Price" : "Save Changes"}
          </Button>,
        ]}
      >
        <div className="sw-ticket-modal-body">
          {/* GENERAL ERROR */}

          {priceErrors.general && (
            <Alert type="error" showIcon title={priceErrors.general} />
          )}

          {/* CATEGORY NAME */}

          <div className="sw-form-field">
            <label>
              Category Name
              <span>*</span>
            </label>

            <Input
              value={priceValues.name}
              maxLength={100}
              placeholder="e.g. Economy, VIP, VVIP"
              className="sw-form-control"
              disabled={saving || !canEdit}
              status={priceErrors.name ? "error" : undefined}
              onChange={(event) => updatePriceField("name", event.target.value)}
              onBlur={() =>
                updatePriceField(
                  "name",
                  toSmartTitleCase(priceValues.name || ""),
                )
              }
            />

            {renderError(priceErrors.name)}
          </div>

          {/* PRICE */}

          <div className="sw-form-field">
            <label>
              Admission Amount
              <span>*</span>
            </label>

            <Space.Compact block>
              <span className="sw-ticket-currency-addon">{currency}</span>

              <InputNumber
                value={priceValues.amount}
                stringMode
                min={0}
                precision={2}
                controls={false}
                placeholder="Enter admission amount"
                className="sw-form-control"
                style={{ width: "100%" }}
                disabled={saving || !canEdit}
                status={priceErrors.amount ? "error" : undefined}
                onChange={(value) => updatePriceField("amount", value)}
              />
            </Space.Compact>

            {renderError(priceErrors.amount)}
          </div>

          {/* DESCRIPTION */}

          <div className="sw-form-field">
            <label>Description</label>

            <TextArea
              value={priceValues.description}
              rows={3}
              placeholder="Describe the benefits of this admission category"
              className="sw-form-control sw-form-control-textarea"
              disabled={saving || !canEdit}
              onChange={(event) =>
                updatePriceField("description", event.target.value)
              }
              onBlur={() =>
                updatePriceField(
                  "description",
                  toSentenceCase(priceValues.description || ""),
                )
              }
            />

            <span className="sw-ticket-help">
              Optional. Explain what visitors receive with this admission
              category.
            </span>
          </div>
        </div>
      </Modal>
    </>
  );
};
