"use client";

import {
  DollarOutlined,
  GiftOutlined,
  TagsOutlined,
  PlusOutlined,
  DeleteOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import { Button, Input, InputNumber, Select } from "antd";
import { setIn } from "formik";
import "@/styles/event/pricing.css";

const modes = [
  {
    value: "free",
    title: "Free admission",
    description: "No entry fee",
    Icon: GiftOutlined,
  },
  {
    value: "general",
    title: "General admission",
    description: "One price for everyone",
    Icon: DollarOutlined,
  },
  {
    value: "tiered",
    title: "Tiered pricing",
    description: "Economy, VIP and more",
    Icon: TagsOutlined,
  },
];
const newPrice = (name = "") => ({ name, amount: "", description: "" });

export const PricingAdmission = ({
  values,
  errors,
  touched,
  getError,
  setFieldValue,
  setTouched,
  setFormikState,
}) => {
  const mode = values.pricing_mode;
  const prices = values.prices || [];
  const touch = (path) => setTouched(setIn(touched, path, true), true);
  const error = (path) => {
    const detail = getError(path);
    return typeof detail === "string" ? (
      <span className="sw-form-error">{detail}</span>
    ) : null;
  };
  const changeMode = (next) => {
    if (next === mode) return;
    setFormikState((prev) => ({
      ...prev,
      values: {
        ...prev.values,
        pricing_mode: next,
        prices:
          next === "free"
            ? []
            : next === "general"
              ? [newPrice("General Admission")]
              : [newPrice("Economy"), newPrice("VIP")],
      },
      errors: { ...prev.errors, pricing_mode: undefined, prices: undefined },
      touched: { ...prev.touched, pricing_mode: true, prices: undefined },
    }));
  };
  const removePrice = (index) =>
    setFormikState((prev) => ({
      ...prev,
      values: {
        ...prev.values,
        prices: prev.values.prices.filter((_, i) => i !== index),
      },
      errors: { ...prev.errors, prices: undefined },
      touched: { ...prev.touched, prices: undefined },
    }));
  return (
    <div className="sw-form-step">
      <div className="sw-form-step-header">
        <div className="sw-form-step-header-icon">
          <DollarOutlined />
        </div>
        <div>
          <h3>Pricing & Admission</h3>
          <p>Specify how visitors can access the event.</p>
        </div>
      </div>
      <div className="sw-form-field">
        <label>
          Admission Type <span>*</span>
        </label>
        <div
          className="sw-pricing-modes"
          role="group"
          aria-label="Admission type"
        >
          {modes.map(({ value, title, description, Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              className={`sw-pricing-mode ${mode === value ? "active" : ""}`}
              onClick={() => changeMode(value)}
            >
              <Icon />
              <strong>{title}</strong>
              <small>{description}</small>
              {mode === value && (
                <CheckCircleOutlined className="sw-pricing-check" />
              )}
            </button>
          ))}
        </div>
        {error("pricing_mode")}
      </div>
      {mode === "free" && (
        <div className="sw-pricing-free">
          <GiftOutlined /> Visitors can attend without paying an admission fee.
        </div>
      )}
      {["general", "tiered"].includes(mode) && (
        <>
          <div className="sw-form-field mt-3">
            <label>
              Currency <span>*</span>
            </label>
            <Select
              className="sw-form-select"
              value={values.currency}
              onChange={(v) => setFieldValue("currency", v)}
              onBlur={() => touch("currency")}
              options={[
                { value: "TZS", label: "TZS — Tanzanian Shilling" },
                { value: "USD", label: "USD — US Dollar" },
                { value: "EUR", label: "EUR — Euro" },
              ]}
            />
            {error("currency")}
          </div>
          <div className="sw-pricing-heading">
            <strong>
              {mode === "general" ? "Admission price" : "Admission categories"}
            </strong>
            {mode === "tiered" && (
              <Button
                htmlType="button"
                icon={<PlusOutlined />}
                onClick={() => setFieldValue("prices", [...prices, newPrice()])}
              >
                Add price
              </Button>
            )}
          </div>
          {prices.map((price, index) => (
            <div className="sw-pricing-row" key={index}>
              <div className="sw-pricing-row-heading">
                <strong>
                  {mode === "general"
                    ? "General Admission"
                    : `Category ${index + 1}`}
                </strong>
                {mode === "tiered" && (
                  <Button
                    htmlType="button"
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label={`Remove category ${index + 1}`}
                    disabled={prices.length <= 2}
                    onClick={() => removePrice(index)}
                  />
                )}
              </div>
              <div className="sw-pricing-fields">
                {mode === "tiered" && (
                  <div className="sw-form-field">
                    <label>
                      Category name <span>*</span>
                    </label>
                    <Input
                      className="sw-form-control"
                      maxLength={100}
                      value={price.name}
                      placeholder="e.g. VIP"
                      onChange={(e) =>
                        setFieldValue(`prices.${index}.name`, e.target.value)
                      }
                      onBlur={() => touch(`prices.${index}.name`)}
                    />
                    {error(`prices.${index}.name`)}
                  </div>
                )}
                <div className="sw-form-field">
                  <label>
                    Amount ({values.currency}) <span>*</span>
                  </label>
                  <InputNumber
                    stringMode
                    controls={false}
                    min={0}
                    max="999999999999.99"
                    precision={2}
                    className="sw-form-control"
                    style={{ width: "100%" }}
                    value={price.amount === "" ? null : price.amount}
                    onChange={(v) =>
                      setFieldValue(`prices.${index}.amount`, v ?? "")
                    }
                    onBlur={() => touch(`prices.${index}.amount`)}
                    placeholder="0.00"
                  />
                  {error(`prices.${index}.amount`)}
                </div>
              </div>
              <div className="sw-form-field mt-2">
                <label>Description (optional)</label>
                <Input.TextArea
                  className="sw-form-control sw-form-control-textarea"
                  rows={2}
                  value={price.description}
                  placeholder="Admission benefits or conditions"
                  onChange={(e) =>
                    setFieldValue(`prices.${index}.description`, e.target.value)
                  }
                />
              </div>
            </div>
          ))}
          {typeof errors.prices === "string" && error("prices")}
        </>
      )}
    </div>
  );
};
