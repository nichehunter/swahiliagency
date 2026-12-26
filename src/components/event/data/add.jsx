"use client";
import { createEvent } from "@/services/agent/eventService";

import { useState } from "react";
import { Modal, message } from "antd";
import {
  AppstoreOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  CloseOutlined,
  EnvironmentOutlined,
  FileTextOutlined,
  PictureOutlined,
  DollarOutlined,
} from "@ant-design/icons";
import AppButton from "@/components/common/AppButton";

import { Button, DatePicker, Input, Select, Steps, Switch, Upload } from "antd";

import * as Yup from "yup";
import dayjs from "dayjs";
import {
  BasicInformation,
  Classification,
  EventSchedule,
  LocationAmenities,
  MediaOptions,
  PricingAdmission,
} from "./steps";
import { Formik, getIn, setIn } from "formik";
import { useConfirm } from "@/components/common/ConfirmProvider";
import { useLoading } from "@/components/common/LoadingProvider";
import { useNotify } from "@/components/common/NotificationProvider";
import { useAuthStore } from "@/stores/authStore";

const basicInformationSchema = Yup.object({
  title: Yup.string()
    .trim()
    .required("This field is required")
    .max(50, "Title must not exceed 50 characters"),

  short_description: Yup.string()
    .trim()
    .required("This field is required")
    .max(100, "Short description must not exceed 100 characters"),

  description: Yup.string().trim().required("This field is required"),
});

const classificationSchema = Yup.object({
  category_id: Yup.number()
    .required("This field is required")
    .moreThan(0, "This field is required"),

  category_name: Yup.string().required(),

  sub_category_id: Yup.number()
    .required("This field is required")
    .moreThan(0, "This field is required"),

  sub_category_name: Yup.string().required(),

  venue_type_id: Yup.number()
    .required("This field is required")
    .moreThan(0, "This field is required"),

  venue_type_name: Yup.string().required(),

  schedule_type: Yup.string()
    .oneOf(["once", "recurring", "irregular", "permanent"])
    .required("Select event schedule type"),
});

const dateTimeSchema = Yup.mixed()
  .nullable()
  .test("valid-date", "Invalid date and time", (value) => {
    return !value || dayjs(value).isValid();
  });

const futureDateSchema = dateTimeSchema.test(
  "not-past-date",
  "Date cannot be earlier than today",
  (value) => !value || !dayjs(value).isBefore(dayjs(), "day"),
);

const occurrenceSchema = Yup.object({
  start_datetime: futureDateSchema.required("Start date and time are required"),

  end_datetime: futureDateSchema
    .required("End date and time are required")
    .test(
      "end-after-start",
      "End date must be after start date",
      function (value) {
        const { start_datetime } = this.parent;

        if (!start_datetime || !value) return true;

        return dayjs(value).isAfter(dayjs(start_datetime));
      },
    ),
});

const recurrenceSchema = Yup.object({
  frequency: Yup.string()
    .oneOf(["daily", "weekly", "monthly", "yearly"])
    .required("Select recurrence frequency"),

  interval: Yup.number()
    .integer()
    .min(1, "Interval must be at least 1")
    .required("Interval is required"),

  weekdays: Yup.array()
    .of(Yup.number().integer().min(0).max(6))
    .when("frequency", {
      is: "weekly",
      then: (schema) => schema.min(1, "Select at least one weekday"),
      otherwise: (schema) => schema.notRequired(),
    })
    .test(
      "unique-weekdays",
      "Duplicate weekdays are not allowed",
      (value) => !value || new Set(value).size === value.length,
    ),

  start_time: dateTimeSchema.required("Start time is required"),

  end_time: dateTimeSchema
    .required("End time is required")
    .test(
      "valid-end-time",
      "End time must be after start time",
      function (value) {
        const { start_time, end_day_offset } = this.parent;

        if (!value || !start_time) return true;

        if (Number(end_day_offset) > 0) return true;

        return (
          dayjs(value).hour() * 3600 +
            dayjs(value).minute() * 60 +
            dayjs(value).second() >
          dayjs(start_time).hour() * 3600 +
            dayjs(start_time).minute() * 60 +
            dayjs(start_time).second()
        );
      },
    ),

  end_day_offset: Yup.number().integer().min(0).max(365).required(),

  starts_on: futureDateSchema.required("Recurrence start date is required"),

  ends_on: futureDateSchema.test(
    "valid-recurrence-end",
    "End date cannot be earlier than start date",
    function (value) {
      const { starts_on } = this.parent;

      if (!value || !starts_on) return true;

      return !dayjs(value)
        .startOf("day")
        .isBefore(dayjs(starts_on).startOf("day"));
    },
  ),

  occurrence_count: Yup.number()
    .nullable()
    .integer()
    .min(1, "Occurrence count must be at least 1")
    .notRequired(),

  recurrence_rule: Yup.string().default(""),
}).test(
  "recurrence-termination",
  "Provide either end date or occurrence count, not both",
  function (value) {
    if (value?.ends_on && value?.occurrence_count != null) {
      return this.createError({
        path: `${this.path}.occurrence_count`,
        message: "Provide either end date or occurrence count, not both",
      });
    }

    return true;
  },
);

const eventScheduleSchema = Yup.object({
  schedule_type: Yup.string()
    .oneOf(["once", "recurring", "irregular", "permanent"])
    .required(),

  timezone: Yup.string().required("Timezone is required"),

  start_date: futureDateSchema.when("schedule_type", {
    is: "once",
    then: (schema) =>
      schema
        .required("Start date and time are required")
        .test(
          "start-not-expired",
          "Start date cannot be in the past",
          (value) => {
            if (!value) return true;

            return !dayjs(value)
              .startOf("day")
              .isBefore(dayjs().startOf("day"));
          },
        ),
    otherwise: (schema) => schema.notRequired(),
  }),

  end_date: futureDateSchema
    .when("schedule_type", {
      is: "once",
      then: (schema) => schema.required("End date and time are required"),
      otherwise: (schema) => schema.notRequired(),
    })
    .test(
      "end-after-start",
      "End date must be after start date",
      function (value) {
        const { start_date, schedule_type } = this.parent;

        if (!["once", "permanent"].includes(schedule_type)) {
          return true;
        }

        if (!value) return true;

        const start =
          start_date || (schedule_type === "permanent" ? dayjs() : null);

        if (!start) return true;

        return dayjs(value).isAfter(dayjs(start));
      },
    ),

  schedule: Yup.mixed()
    .nullable()
    .when("schedule_type", {
      is: "recurring",
      then: () => recurrenceSchema.required("Event schedule is required"),
      otherwise: (schema) => schema.notRequired(),
    }),

  occurrences: Yup.array().when("schedule_type", {
    is: "irregular",
    then: (schema) =>
      schema
        .of(occurrenceSchema)
        .min(1, "Provide at least one occurrence")
        .required()
        .test(
          "unique-occurrences",
          "Duplicate occurrence start dates are not allowed",
          (items) => {
            if (!items) return true;

            const dates = items
              .filter(
                (item) =>
                  dayjs(item.start_datetime).isValid() &&
                  item.start_datetime != null,
              )
              .map((item) => dayjs(item.start_datetime).valueOf());

            return new Set(dates).size === dates.length;
          },
        ),
    otherwise: (schema) => schema.notRequired(),
  }),
});

const locationAmenitiesSchema = Yup.object({
  address: Yup.string()
    .trim()
    .required("This field is required")
    .matches(
      /^[^,\s][^,]*\s*,\s*[^,\s][^,]*$/,
      "Enter location as Place, City",
    ),

  latitude: Yup.number()
    .typeError("Latitude must be a number")
    .min(-90, "Latitude must be between -90 and 90")
    .max(90, "Latitude must be between -90 and 90")
    .required("This field is required"),

  longitude: Yup.number()
    .typeError("Longitude must be a number")
    .min(-180, "Longitude must be between -180 and 180")
    .max(180, "Longitude must be between -180 and 180")
    .required("This field is required"),

  amenities: Yup.array()
    .of(Yup.number().integer().positive())
    .test(
      "unique-amenities",
      "Duplicate amenities are not allowed",
      (items) => !items || new Set(items).size === items.length,
    )
    .notRequired(),
});

const pricingSchema = Yup.object({
  pricing_mode: Yup.string()
    .oneOf(["free", "general", "tiered"])
    .required("Select admission type"),
  currency: Yup.string().oneOf(["TZS", "USD", "EUR"]).required(),
  prices: Yup.array()
    .of(
      Yup.object({
        name: Yup.string().trim().max(100).required("Enter admission name"),
        amount: Yup.string()
          .required("Enter amount")
          .matches(
            /^\d{1,12}(\.\d{1,2})?$/,
            "Enter a valid amount with up to 2 decimal places",
          ),
        description: Yup.string().default(""),
      }),
    )
    .required()
    .test("pricing-rules", function (items) {
      const mode = this.parent.pricing_mode;
      const fail = (message) => this.createError({ message });
      const rows = items || [];
      if (mode === "free")
        return rows.length === 0 || fail("Free events cannot have prices");
      if (mode === "general" && rows.length !== 1)
        return fail("Provide one admission price");
      if (mode === "tiered" && rows.length < 2)
        return fail("Provide at least two admission categories");
      if (!rows.some((row) => Number(row.amount) > 0))
        return fail("At least one price must be greater than zero");
      const names = rows.map((row) => (row.name || "").trim().toLowerCase());
      return (
        new Set(names).size === names.length ||
        fail("Admission names must be unique")
      );
    }),
});

const mediaOptionsSchema = Yup.object({
  medias: Yup.array()
    .of(
      Yup.object({
        media_type_id: Yup.number().positive().required(),

        media_type_name: Yup.string().required(),

        image_base64: Yup.string()
          .required("Image data is required")
          .matches(/^[A-Za-z0-9+/]+={0,2}$/, "Invalid Base64 image")
          .test("image-size", "Image must not be more than 1 MB", (value) => {
            if (!value) return true;
            const padding = value.endsWith("==")
              ? 2
              : value.endsWith("=")
                ? 1
                : 0;
            return (
              value.length % 4 === 0 &&
              (value.length * 3) / 4 - padding <= 1024 * 1024
            );
          }),
        image_name: Yup.string().required("Image name is required"),
        content_type: Yup.string()
          .oneOf(["image/jpeg", "image/png", "image/webp"])
          .required(),
        sort_order: Yup.number().integer().min(0),
        duration_seconds: Yup.number().nullable().integer().min(0),
      }),
    )
    .min(1, "At least one image is required")
    .required()
    .test(
      "has-image",
      "At least one image is required",
      (medias) =>
        medias?.some(
          (media) => media.media_type_name?.toLowerCase() === "image",
        ) || false,
    ),

  is_featured: Yup.boolean().default(false),
});

const stepSchemas = [
  basicInformationSchema,
  classificationSchema,
  eventScheduleSchema,
  locationAmenitiesSchema,
  pricingSchema,
  mediaOptionsSchema,
];

const validationSchema = stepSchemas.reduce(
  (schema, stepSchema) => schema.concat(stepSchema),
  Yup.object(),
);

const initialValues = {
  // STEP 1: BASIC INFORMATION
  title: "",
  description: "",
  short_description: "",

  // STEP 2: CLASSIFICATION
  category_id: 0,
  category_name: "",

  sub_category_id: 0,
  sub_category_name: "",

  venue_type_id: 0,
  venue_type_name: "",

  schedule_type: "once",

  // STEP 3: EVENT SCHEDULE
  start_date: null,
  end_date: null,

  timezone: "Africa/Nairobi",

  schedule: {
    frequency: "weekly",
    interval: 1,
    weekdays: [],
    start_time: null,
    end_time: null,
    end_day_offset: 0,
    starts_on: null,
    ends_on: null,
    occurrence_count: null,
    recurrence_rule: "",
  },

  occurrences: [],

  // STEP 4: LOCATION & AMENITIES
  address: "",
  latitude: null,
  longitude: null,

  amenities: [],

  // STEP 5: PRICING & ADMISSION
  pricing_mode: "",
  currency: "TZS",
  prices: [],

  // STEP 6: MEDIA & OPTIONS
  medias: [],
  is_featured: false,
};

const getBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.readAsDataURL(file);

    reader.onload = () => {
      const result = reader.result;

      const base64 = String(result).split(",")[1];

      resolve(base64);
    };

    reader.onerror = (error) => reject(error);
  });

const getEventStatus = (startDate) => {
  if (!startDate) {
    return {
      id: null,
      name: null,
    };
  }

  const start = dayjs(startDate);
  const now = dayjs();

  if (start.isAfter(now)) {
    return {
      id: 15,
      name: "Pending",
    };
  }

  return {
    id: 16,
    name: "Ongoing",
  };
};

const stages = [
  {
    title: "Basic Info",
    content: "General details",
    icon: <FileTextOutlined />,
  },
  {
    title: "Classification",
    content: "Category & type",
    icon: <AppstoreOutlined />,
  },
  {
    title: "Schedule",
    content: "Date & recurrence",
    icon: <CalendarOutlined />,
  },
  {
    title: "Location",
    content: "Venue & amenities",
    icon: <EnvironmentOutlined />,
  },
  {
    title: "Pricing",
    content: "Admission fees",
    icon: <DollarOutlined />,
  },
  {
    title: "Media",
    content: "Images & visibility",
    icon: <PictureOutlined />,
  },
];

export const EventAdd = ({ open, onClose, setIndex }) => {
  const [currentStep, setCurrentStep] = useState(0);

  const confirm = useConfirm();
  const loading = useLoading();
  const notify = useNotify();

  const user = useAuthStore((state) => state.user);
  const company = useAuthStore((state) => state.company);

  const handleClose = () => {
    setCurrentStep(0);
    onClose();
  };

  const validateCurrentStep = async ({ values, setTouched }) => {
    try {
      await stepSchemas[currentStep].validate(values, {
        abortEarly: false,
      });

      return {
        valid: true,
        errors: {},
      };
    } catch (error) {
      let stepErrors = {};
      let stepTouched = {};

      const validationErrors = error.inner?.length ? error.inner : [error];

      validationErrors.forEach((item) => {
        if (item.path) {
          stepErrors = setIn(stepErrors, item.path, item.message);

          stepTouched = setIn(stepTouched, item.path, true);
        }
      });

      console.log("ONLY CURRENT STEP ERRORS:", stepErrors);

      await setTouched(stepTouched, true);

      return {
        valid: false,
        errors: stepErrors,
      };
    }
  };

  const handleSubmit = async (values, { setSubmitting, resetForm }) => {
    confirm({
      title: "Create Event?",
      content:
        "Are you sure you want to create this event with the information provided?",
      type: "success",
      okText: "Yes, Create",
      cancelText: "No, Cancel",

      onCancel: () => {
        setSubmitting(false);
      },

      onOk: async () => {
        try {
          await loading.run(async () => {
            // =====================================
            // 1. PREPARE COMMON EVENT INFORMATION
            // =====================================

            const data = {
              owner_id: company.id,
              owner_name: company.name,

              title: values.title.trim(),

              description: values.description.trim(),

              short_description: values.short_description.trim(),

              address: values.address.trim(),

              status_id: 20,
              status_name: "draft",

              creator_id: user.id,
              creator_name: user.first_name,

              latitude: Number(values.latitude),
              longitude: Number(values.longitude),

              category_id: values.category_id,
              category_name: values.category_name,

              sub_category_id: values.sub_category_id,
              sub_category_name: values.sub_category_name,

              venue_type_id: values.venue_type_id,
              venue_type_name: values.venue_type_name,

              schedule_type: values.schedule_type,
              timezone: values.timezone,

              pricing_mode: values.pricing_mode,
              currency: values.currency,
              prices:
                values.pricing_mode === "free"
                  ? []
                  : values.prices.map((price, index) => ({
                      name: price.name.trim(),
                      amount: Number(price.amount).toFixed(2),
                      description: (price.description || "").trim(),
                      sort_order: index,
                    })),
              is_featured: values.is_featured,

              amenities: values.amenities || [],

              start_date: null,
              end_date: null,

              schedule: null,
              occurrences: [],
            };

            // =====================================
            // 2. PREPARE EVENT SCHEDULE
            // =====================================

            let eventStatus = {
              id: 15,
              name: "Pending",
            };

            switch (values.schedule_type) {
              // ---------------------------------
              // ONE-TIME EVENT
              // ---------------------------------

              case "once": {
                data.start_date = dayjs(values.start_date).toISOString();

                data.end_date = dayjs(values.end_date).toISOString();

                eventStatus = getEventStatus(values.start_date);

                break;
              }

              // ---------------------------------
              // RECURRING EVENT
              // ---------------------------------

              case "recurring": {
                const schedule = values.schedule;

                data.schedule = {
                  frequency: schedule.frequency,

                  interval: Number(schedule.interval),

                  weekdays: schedule.weekdays || [],

                  start_time: dayjs(schedule.start_time).format("HH:mm:ss"),

                  end_time: dayjs(schedule.end_time).format("HH:mm:ss"),

                  end_day_offset: Number(schedule.end_day_offset || 0),

                  starts_on: dayjs(schedule.starts_on).format("YYYY-MM-DD"),

                  ends_on: schedule.ends_on
                    ? dayjs(schedule.ends_on).format("YYYY-MM-DD")
                    : null,

                  occurrence_count:
                    schedule.occurrence_count != null
                      ? Number(schedule.occurrence_count)
                      : null,

                  recurrence_rule: "",
                };

                // Initial status is pending.
                // Actual status should be determined
                // from generated occurrences.
                eventStatus = {
                  id: 15,
                  name: "Pending",
                };

                break;
              }

              // ---------------------------------
              // IRREGULAR EVENT
              // ---------------------------------

              case "irregular": {
                data.occurrences = (values.occurrences || [])
                  .map((item) => ({
                    start_datetime: dayjs(item.start_datetime).toISOString(),

                    end_datetime: dayjs(item.end_datetime).toISOString(),
                  }))
                  .sort(
                    (a, b) =>
                      dayjs(a.start_datetime).valueOf() -
                      dayjs(b.start_datetime).valueOf(),
                  );

                const now = dayjs();

                const activeOccurrence = data.occurrences.find(
                  (item) =>
                    !dayjs(item.start_datetime).isAfter(now) &&
                    dayjs(item.end_datetime).isAfter(now),
                );

                eventStatus = activeOccurrence
                  ? {
                      id: 16,
                      name: "Ongoing",
                    }
                  : {
                      id: 15,
                      name: "Pending",
                    };

                break;
              }

              // ---------------------------------
              // PERMANENT EVENT
              // ---------------------------------

              case "permanent": {
                data.start_date = values.start_date
                  ? dayjs(values.start_date).toISOString()
                  : null;

                data.end_date = values.end_date
                  ? dayjs(values.end_date).toISOString()
                  : null;

                eventStatus = values.start_date
                  ? getEventStatus(values.start_date)
                  : {
                      id: 16,
                      name: "Ongoing",
                    };

                break;
              }

              default:
                throw new Error("Invalid event schedule type");
            }

            // =====================================
            // 3. EVENT STATUS
            // =====================================

            data.event_status_id = eventStatus.id;
            data.event_status_name = eventStatus.name;

            // =====================================
            // 4. PREPARE JSON PAYLOAD WITH BASE64 IMAGES
            // =====================================
            data.medias = values.medias.map((media, index) => ({
              media_type_id: media.media_type_id,
              media_type_name: media.media_type_name,
              image_base64: media.image_base64,
              image_name: media.image_name,
              content_type: media.content_type,
              sort_order: index,
              duration_seconds: media.duration_seconds ?? null,
            }));

            await createEvent(data);
          }, "Creating event...");

          onClose();
          setIndex((prev) => prev + 1);
          resetForm();
          setCurrentStep(0);

          notify.success(
            "Event Created Successfully",
            "The event has been created successfully.",
          );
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

            if (
              Array.isArray(firstError) &&
              typeof firstError[0] === "string"
            ) {
              errorMessage = firstError[0];
            } else if (firstError) {
              errorMessage = JSON.stringify(firstError);
            }
          }

          notify.error("Failed to Create Event", errorMessage);
        } finally {
          setSubmitting(false);
        }
      },
    });
  };

  return (
    <Modal
      open={open}
      onCancel={handleClose}
      footer={null}
      width={1150}
      centered
      destroyOnHidden
      className="sw-form-modal sw-event-add-modal"
      closeIcon={false}
      mask={{
        closable: !loading,
      }}
      keyboard={!loading}
      title={
        <div className="sw-form-modal-title">
          <div className="sw-form-modal-title-icon">
            <CalendarOutlined />
          </div>

          <div className="sw-form-modal-title-content">
            <h2>Create Event</h2>

            <p>Add a new event to the SwahiliExpi platform.</p>
          </div>
        </div>
      }
    >
      <Formik
        initialValues={initialValues}
        validationSchema={validationSchema}
        onSubmit={handleSubmit}
      >
        {({
          values,
          errors,
          touched,
          setFieldValue,
          setFormikState,
          handleChange,
          handleBlur,
          handleSubmit,
          setTouched,
          isSubmitting,
        }) => {
          /* =================================================
             ERROR
          ================================================= */

          const getError = (field) => {
            const fieldTouched = getIn(touched, field);
            const fieldError = getIn(errors, field);

            return fieldTouched && fieldError ? fieldError : null;
          };

          /* =================================================
             NEXT STEP
          ================================================= */

          const handleNext = async () => {
            const result = await validateCurrentStep({
              values,
              touched,
              setTouched,
            });

            if (!result.valid) {
              message.error(
                "Please complete all required fields before continuing.",
              );

              return;
            }

            setCurrentStep((prev) => Math.min(prev + 1, stages.length - 1));
          };

          /* =================================================
             PREVIOUS STEP
          ================================================= */

          const handlePrevious = () => {
            setCurrentStep((prev) => Math.max(prev - 1, 0));
          };

          const stepProps = {
            values,
            errors,
            touched,
            setFieldValue,
            setFormikState,
            handleChange,
            handleBlur,
            setTouched,
            getError,
            getBase64,
          };

          return (
            <form className="sw-form" onSubmit={handleSubmit} noValidate>
              <div className="sw-form-stepper">
                <Steps
                  current={currentStep}
                  items={stages}
                  size="small"
                  responsive
                />
              </div>

              <div className="sw-form-content">
                {/* STEP 1: BASIC INFORMATION */}

                {currentStep === 0 && <BasicInformation {...stepProps} />}

                {/* STEP 2: CLASSIFICATION */}

                {currentStep === 1 && <Classification {...stepProps} />}

                {/* STEP 3: EVENT SCHEDULE */}

                {currentStep === 2 && <EventSchedule {...stepProps} />}

                {/* STEP 4: LOCATION & AMENITIES */}

                {currentStep === 3 && <LocationAmenities {...stepProps} />}

                {/* STEP 5: PRICING & ADMISSION */}
                {currentStep === 4 && <PricingAdmission {...stepProps} />}

                {/* STEP 6: MEDIA & OPTIONS */}
                {currentStep === 5 && <MediaOptions {...stepProps} />}
              </div>

              <div className="sw-form-footer">
                <div className="sw-form-footer-progress">
                  <span>
                    Step {currentStep + 1} of {stages.length}
                  </span>

                  <div className="sw-form-progress">
                    <span
                      style={{
                        width: `${((currentStep + 1) / stages.length) * 100}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="sw-form-actions">
                  <AppButton
                    type="danger"
                    htmlType="button"
                    loading={isSubmitting}
                    onClick={handleClose}
                    disabled={isSubmitting}
                    icon={<CloseOutlined />}
                  >
                    Cancel
                  </AppButton>

                  {currentStep > 0 && (
                    <Button
                      htmlType="button"
                      className="sw-form-previous-button"
                      icon={<ArrowLeftOutlined />}
                      onClick={handlePrevious}
                      disabled={isSubmitting}
                    >
                      Previous
                    </Button>
                  )}

                  {currentStep < stages.length - 1 ? (
                    <Button
                      htmlType="button"
                      className="sw-form-next-button"
                      icon={<ArrowRightOutlined />}
                      iconPlacement="end"
                      onClick={handleNext}
                      disabled={isSubmitting}
                    >
                      Continue
                    </Button>
                  ) : (
                    <AppButton
                      type="save"
                      htmlType="submit"
                      loading={isSubmitting}
                      disabled={isSubmitting}
                      icon={<CheckOutlined />}
                    >
                      Save
                    </AppButton>
                  )}
                </div>
              </div>
            </form>
          );
        }}
      </Formik>
    </Modal>
  );
};
