/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { useEffect, useState } from "react";

import { Button, Tag, Empty } from "antd";

import {
  EditOutlined,
  SaveOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";

import { Formik, getIn } from "formik";

import dayjs from "dayjs";

import { useConfirm } from "@/components/common/ConfirmProvider";
import { useLoading } from "@/components/common/LoadingProvider";
import { useNotify } from "@/components/common/NotificationProvider";

import { ScheduleSkeleton } from "@/components/common/sekeleton/ScheduleSkeleton";

import {
  loadEventSchedule,
  patchEventSchedule,
} from "@/services/agent/eventService";

// Adjust this import to your existing steps directory.
import { EventSchedule } from "../../data/steps";

const scheduleTypes = {
  once: "One-time Event",
  recurring: "Recurring Event",
  irregular: "Irregular Event",
  permanent: "Permanent Event",
};

const frequencies = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const formatDate = (value) =>
  value ? dayjs(value).format("DD MMM YYYY") : "Not specified";

const formatTime = (value) =>
  value ? dayjs(value).format("HH:mm") : "Not specified";

const parseTime = (value) => (value ? dayjs(`2000-01-01T${value}`) : null);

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
   PREPARE FORM VALUES
========================================== */

const prepareFormValues = (data) => {
  const schedule = data?.schedule || {};

  const today = dayjs().startOf("day");

  let recurrenceStart = schedule.starts_on ? dayjs(schedule.starts_on) : today;

  if (recurrenceStart.isBefore(today, "day")) {
    recurrenceStart = today;
  }

  return {
    schedule_type: data?.schedule_type || "once",

    timezone: data?.timezone || "Africa/Nairobi",

    start_date: data?.start_date ? dayjs(data.start_date) : null,

    end_date: data?.end_date ? dayjs(data.end_date) : null,

    schedule: {
      frequency: schedule.frequency || "weekly",

      interval: schedule.interval || 1,

      weekdays: schedule.weekdays || [],

      start_time: parseTime(schedule.start_time),

      end_time: parseTime(schedule.end_time),

      end_day_offset: schedule.end_day_offset || 0,

      starts_on: recurrenceStart,

      ends_on: schedule.ends_on ? dayjs(schedule.ends_on) : null,

      occurrence_count: schedule.occurrence_count ?? null,

      recurrence_rule: "",
    },

    occurrences: (data?.occurrences || [])
      .filter((item) => item.is_editable)
      .map((item) => ({
        id: item.id,

        start_datetime: dayjs(item.start_datetime),

        end_datetime: dayjs(item.end_datetime),
      })),
  };
};

/* ==========================================
   VALIDATE SCHEDULE
========================================== */

const validateSchedule = (values, originalData) => {
  const errors = {};

  const now = dayjs();

  const scheduleType = values.schedule_type;

  if (scheduleType === "once" || scheduleType === "permanent") {
    const start = values.start_date;
    const end = values.end_date;

    if (scheduleType === "once") {
      if (!start) {
        errors.start_date = "Start date is required.";
      }

      if (!end) {
        errors.end_date = "End date is required.";
      }
    }

    const startChanged =
      (start?.toISOString() || null) !==
      (originalData.start_date
        ? dayjs(originalData.start_date).toISOString()
        : null);

    if (start && startChanged && !start.isAfter(now)) {
      errors.start_date = "Start date must be in the future.";
    }

    if (
      scheduleType === "permanent" &&
      originalData.start_date &&
      !dayjs(originalData.start_date).isAfter(now) &&
      startChanged
    ) {
      errors.start_date =
        "The existing availability start date cannot be changed.";
    }

    if (end && !end.isAfter(now)) {
      errors.end_date = "End date must be in the future.";
    }

    if (start && end && !end.isAfter(start)) {
      errors.end_date = "End date must be later than start date.";
    }
  }

  if (scheduleType === "recurring") {
    const schedule = values.schedule;

    const scheduleErrors = {};

    if (!schedule.frequency) {
      scheduleErrors.frequency = "Select recurrence frequency.";
    }

    if (
      !Number.isInteger(Number(schedule.interval)) ||
      Number(schedule.interval) < 1
    ) {
      scheduleErrors.interval = "Enter a valid recurrence interval.";
    }

    if (schedule.frequency === "weekly" && !schedule.weekdays?.length) {
      scheduleErrors.weekdays = "Select at least one weekday.";
    }

    if (!schedule.starts_on) {
      scheduleErrors.starts_on = "Start date is required.";
    } else if (schedule.starts_on.isBefore(now, "day")) {
      scheduleErrors.starts_on = "Start date cannot be in the past.";
    }

    if (!schedule.start_time) {
      scheduleErrors.start_time = "Start time is required.";
    }

    if (!schedule.end_time) {
      scheduleErrors.end_time = "End time is required.";
    }

    if (
      schedule.start_time &&
      schedule.end_time &&
      Number(schedule.end_day_offset) === 0 &&
      schedule.end_time.format("HH:mm:ss") <=
        schedule.start_time.format("HH:mm:ss")
    ) {
      scheduleErrors.end_time = "End time must be later than start time.";
    }

    if (
      schedule.ends_on &&
      schedule.starts_on &&
      schedule.ends_on.isBefore(schedule.starts_on, "day")
    ) {
      scheduleErrors.ends_on = "End date cannot be earlier than start date.";
    }

    if (schedule.ends_on && schedule.occurrence_count != null) {
      scheduleErrors.occurrence_count =
        "Select either an end date or occurrence count.";
    }

    if (
      schedule.occurrence_count != null &&
      (!Number.isInteger(Number(schedule.occurrence_count)) ||
        Number(schedule.occurrence_count) < 1)
    ) {
      scheduleErrors.occurrence_count = "Enter a valid occurrence count.";
    }

    if (Object.keys(scheduleErrors).length) {
      errors.schedule = scheduleErrors;
    }
  }

  if (scheduleType === "irregular") {
    const occurrenceErrors = [];

    const seenStarts = new Set();

    values.occurrences.forEach((item, index) => {
      const itemErrors = {};

      if (!item.start_datetime) {
        itemErrors.start_datetime = "Start date is required.";
      } else if (!item.start_datetime.isAfter(now)) {
        itemErrors.start_datetime = "Start date must be in the future.";
      } else {
        const start = item.start_datetime.valueOf();

        if (seenStarts.has(start)) {
          itemErrors.start_datetime = "Duplicate occurrence start date.";
        }

        seenStarts.add(start);
      }

      if (!item.end_datetime) {
        itemErrors.end_datetime = "End date is required.";
      } else if (
        item.start_datetime &&
        !item.end_datetime.isAfter(item.start_datetime)
      ) {
        itemErrors.end_datetime = "End date must be later than start date.";
      }

      if (Object.keys(itemErrors).length) {
        occurrenceErrors[index] = itemErrors;
      }
    });

    if (occurrenceErrors.length) {
      errors.occurrences = occurrenceErrors;
    }
  }

  return errors;
};

/* ==========================================
   BUILD API PAYLOAD
========================================== */

const buildPayload = (values, originalData) => {
  const scheduleType = values.schedule_type;

  if (scheduleType === "once" || scheduleType === "permanent") {
    const payload = {};

    ["start_date", "end_date"].forEach((field) => {
      const currentValue = values[field] ? values[field].toISOString() : null;

      const originalValue = originalData[field]
        ? dayjs(originalData[field]).toISOString()
        : null;

      if (currentValue !== originalValue) {
        payload[field] = currentValue;
      }
    });

    return payload;
  }

  if (scheduleType === "recurring") {
    const schedule = values.schedule;

    return {
      schedule: {
        frequency: schedule.frequency,

        interval: Number(schedule.interval),

        weekdays:
          schedule.frequency === "weekly" ? schedule.weekdays || [] : [],

        start_time: schedule.start_time.format("HH:mm:ss"),

        end_time: schedule.end_time.format("HH:mm:ss"),

        end_day_offset: Number(schedule.end_day_offset || 0),

        starts_on: schedule.starts_on.format("YYYY-MM-DD"),

        ends_on: schedule.ends_on
          ? schedule.ends_on.format("YYYY-MM-DD")
          : null,

        occurrence_count:
          schedule.occurrence_count == null
            ? null
            : Number(schedule.occurrence_count),

        recurrence_rule: "",
      },
    };
  }

  if (scheduleType === "irregular") {
    return {
      occurrences: values.occurrences.map((item) => ({
        ...(item.id ? { id: item.id } : {}),

        start_datetime: item.start_datetime.toISOString(),

        end_datetime: item.end_datetime.toISOString(),
      })),
    };
  }

  return {};
};

/* ==========================================
   SCHEDULE TAB
========================================== */

export const ScheduleTab = ({ dataId }) => {
  const [loadingData, setLoadingData] = useState(false);

  const [editingSchedule, setEditingSchedule] = useState(false);

  const [data, setData] = useState(null);

  const [index, setIndex] = useState(0);

  const notify = useNotify();

  const confirm = useConfirm();

  const loading = useLoading();

  /* ==========================================
     LOAD EVENT SCHEDULE
  ========================================== */

  useEffect(() => {
    if (!dataId) return;

    let cancelled = false;

    const fetchData = async () => {
      setLoadingData(true);

      try {
        const response = await loadEventSchedule(dataId);

        if (!cancelled) {
          setData(response?.data || response);
          setEditingSchedule(false);
        }
      } catch (error) {
        if (cancelled) return;

        const errors = extractError(error?.response?.data);

        notify.error(
          "Failed to Load Event Schedule",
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
  }, [dataId, index]);

  /* ==========================================
     SAVE EVENT SCHEDULE
  ========================================== */

  const handleSaveSchedule = (values, { setSubmitting }) => {
    const payload = buildPayload(values, data);

    if (!Object.keys(payload).length) {
      notify.info("No Changes", "No changes to save.");

      setSubmitting(false);
      setEditingSchedule(false);

      return;
    }

    confirm({
      title: "Update Event Schedule?",

      content:
        data.schedule_type === "recurring"
          ? "The future occurrences will be regenerated using the new recurrence configuration. Historical occurrences will remain unchanged."
          : "Are you sure you want to update this event schedule?",

      type: "success",

      okText: "Yes, Update",

      cancelText: "No, Cancel",

      onOk: async () => {
        try {
          await loading.run(async () => {
            await patchEventSchedule(dataId, payload);
          }, "Updating event schedule...");

          setEditingSchedule(false);

          setIndex((previous) => previous + 1);

          notify.success(
            "Schedule Updated Successfully",
            "The event schedule has been updated.",
          );
        } catch (error) {
          const errors = extractError(error?.response?.data);

          notify.error(
            "Failed to Update Schedule",
            errors.join("\n") || error.message || "Something went wrong.",
          );
        } finally {
          setSubmitting(false);
        }
      },

      onCancel: () => {
        setSubmitting(false);
      },
    });
  };

  /* ==========================================
     DISPLAY DATE INFORMATION
  ========================================== */

  const renderDateSchedule = () => (
    <div className="sw-details-schedule">
      <ScheduleItem
        icon={<CalendarOutlined />}
        label="Start Date"
        value={formatDate(data.start_date)}
      />

      <div className="sw-details-schedule-divider" />

      <ScheduleItem
        icon={<ClockCircleOutlined />}
        label="Start Time"
        value={formatTime(data.start_date)}
        description={data.timezone}
      />

      <div className="sw-details-schedule-divider" />

      <ScheduleItem
        icon={<CalendarOutlined />}
        label="End Date"
        value={data.end_date ? formatDate(data.end_date) : "No expiration"}
      />

      <div className="sw-details-schedule-divider" />

      <ScheduleItem
        icon={<ClockCircleOutlined />}
        label="End Time"
        value={data.end_date ? formatTime(data.end_date) : "Not applicable"}
        description={data.timezone}
      />
    </div>
  );

  /* ==========================================
     DISPLAY RECURRING SCHEDULE
  ========================================== */

  const renderRecurringSchedule = () => {
    const schedule = data.schedule;

    if (!schedule) {
      return (
        <div className="sw-recurrence-not-configured">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <div>
                <h4>Recurrence Not Configured</h4>

                <p>
                  This event has not been configured with a recurrence schedule.
                </p>
              </div>
            }
          >
            <Button
              type="primary"
              icon={<CalendarOutlined />}
              className="sw-details-save-action"
              onClick={() => setEditingSchedule(true)}
            >
              Configure Schedule
            </Button>
          </Empty>
        </div>
      );
    }

    return (
      <div className="sw-details-recurrence">
        <div className="sw-details-recurrence-grid">
          <ScheduleItem
            icon={<ReloadOutlined />}
            label="Frequency"
            value={frequencies[schedule.frequency] || schedule.frequency}
          />

          <ScheduleItem
            icon={<ReloadOutlined />}
            label="Repeat Interval"
            value={schedule.interval}
          />

          <ScheduleItem
            icon={<ClockCircleOutlined />}
            label="Start Time"
            value={schedule.start_time?.slice(0, 5)}
          />

          <ScheduleItem
            icon={<ClockCircleOutlined />}
            label="End Time"
            value={schedule.end_time?.slice(0, 5)}
            description={
              schedule.end_day_offset > 0
                ? `+${schedule.end_day_offset} day(s)`
                : "Same day"
            }
          />

          <ScheduleItem
            icon={<CalendarOutlined />}
            label="Starts On"
            value={formatDate(schedule.starts_on)}
          />

          <ScheduleItem
            icon={<CalendarOutlined />}
            label="Recurrence Ends"
            value={
              schedule.ends_on
                ? formatDate(schedule.ends_on)
                : schedule.occurrence_count != null
                  ? `${schedule.occurrence_count} occurrence(s)`
                  : "Never"
            }
          />
        </div>

        {schedule.frequency === "weekly" && (
          <div className="sw-details-recurrence-days">
            <label>Repeats On</label>

            <div className="sw-details-weekdays">
              {weekdays.map((day, dayIndex) => (
                <span
                  key={day}
                  className={`sw-details-weekday ${
                    schedule.weekdays?.includes(dayIndex)
                      ? "sw-details-weekday-active"
                      : ""
                  }`}
                >
                  {day.slice(0, 3)}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  /* ==========================================
     DISPLAY OCCURRENCES
  ========================================== */

  const renderOccurrences = () => {
    const now = dayjs();
    const occurrences = [...(data.occurrences || [])]
      .filter((item) => dayjs(item.end_datetime).isAfter(now))
      .sort(
        (a, b) =>
          dayjs(a.start_datetime).valueOf() - dayjs(b.start_datetime).valueOf(),
      );
    const nextOccurrence = occurrences.find(
      (item) =>
        item.status === "scheduled" && dayjs(item.start_datetime).isAfter(now),
    );
    const groupedOccurrences = occurrences.reduce((groups, item) => {
      const month = dayjs(item.start_datetime).format("MMMM YYYY");
      if (!groups[month]) {
        groups[month] = [];
      }
      groups[month].push(item);
      return groups;
    }, {});
    const getOccurrenceStatus = (item) => {
      if (item.status === "cancelled") {
        return {
          label: "Cancelled",
          className: "cancelled",
        };
      }
      if (item.status === "postponed") {
        return {
          label: "Postponed",
          className: "postponed",
        };
      }
      if (
        item.status === "completed" ||
        !dayjs(item.end_datetime).isAfter(now)
      ) {
        return {
          label: "Completed",
          className: "completed",
        };
      }
      if (
        item.status === "scheduled" &&
        !dayjs(item.start_datetime).isAfter(now) &&
        dayjs(item.end_datetime).isAfter(now)
      ) {
        return {
          label: "Ongoing",
          className: "ongoing",
        };
      }
      if (item.id === nextOccurrence?.id) {
        return {
          label: "Next Event",
          className: "next",
        };
      }
      return {
        label: "Scheduled",
        className: "scheduled",
      };
    };
    return (
      <div className="sw-details-occurrences">
        <div className="sw-details-occurrences-header">
          <div>
            <h3>Current & Upcoming Occurrences</h3>
            <p>Explore upcoming event dates</p>
          </div>
          <span className="sw-occurrences-count">
            {occurrences.length} Occurrences
          </span>
        </div>
        {!occurrences.length ? (
          <Empty description="No upcoming occurrences" />
        ) : (
          <div className="sw-occurrence-months">
            {Object.entries(groupedOccurrences).map(([month, items]) => (
              <div className="sw-occurrence-month" key={month}>
                <div className="sw-occurrence-month-header">
                  <CalendarOutlined />
                  <h4>{month}</h4>
                  <span>{items.length}</span>
                </div>
                <div className="sw-occurrence-grid">
                  {items.map((item) => {
                    const start = dayjs(item.start_datetime);
                    const end = dayjs(item.end_datetime);
                    const occurrenceStatus = getOccurrenceStatus(item);
                    const isSameDay = start.isSame(end, "day");
                    return (
                      <div
                        key={item.id}
                        className={`sw-occurrence-card sw-occurrence-card--${occurrenceStatus.className}`}
                      >
                        <div className="sw-occurrence-day">
                          {start.format("ddd")}
                        </div>
                        <div className="sw-occurrence-date">
                          {start.format("DD")}
                        </div>
                        <div className="sw-occurrence-month-label">
                          {start.format("MMM YYYY")}
                        </div>
                        <div className="sw-occurrence-time">
                          <ClockCircleOutlined />
                          <span>
                            {start.format("HH:mm")}
                            {" – "}
                            {end.format("HH:mm")}
                          </span>
                        </div>
                        {!isSameDay && (
                          <div className="sw-occurrence-end-date">
                            Ends {end.format("DD MMM")}
                          </div>
                        )}
                        <div
                          className={`sw-occurrence-status sw-occurrence-status--${occurrenceStatus.className}`}
                        >
                          <span className="sw-occurrence-status-dot" />
                          {occurrenceStatus.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  /* ==========================================
     RENDER
  ========================================== */

  if (loadingData) {
    return <ScheduleSkeleton />;
  }

  if (!data) {
    return <Empty description="Schedule unavailable" />;
  }

  return (
    <Formik
      key={`${dataId}-${index}-${editingSchedule}`}
      initialValues={prepareFormValues(data)}
      validate={(values) => validateSchedule(values, data)}
      onSubmit={handleSaveSchedule}
      enableReinitialize
    >
      {({
        values,
        errors,
        touched,
        setTouched,
        setFieldValue,
        handleSubmit,
        resetForm,
        isSubmitting,
        dirty,
      }) => {
        const getError = (field) => {
          const fieldTouched = getIn(touched, field);

          return fieldTouched ? getIn(errors, field) : null;
        };

        return (
          <div className="sw-details-content">
            <section className="sw-details-card">
              <div className="sw-details-card-header">
                <div>
                  <h2>Schedule</h2>

                  <p>Manage event dates and recurrence</p>
                </div>

                {!editingSchedule ? (
                  <Button
                    type="text"
                    icon={<EditOutlined />}
                    className="sw-details-card-action"
                    disabled={!data.is_editable}
                    onClick={() => setEditingSchedule(true)}
                  >
                    Edit
                  </Button>
                ) : (
                  <div className="sw-details-edit-actions">
                    <Button
                      type="text"
                      className="sw-details-cancel-action"
                      disabled={isSubmitting}
                      onClick={() => {
                        resetForm();
                        setEditingSchedule(false);
                      }}
                    >
                      Cancel
                    </Button>

                    <Button
                      type="primary"
                      icon={<SaveOutlined />}
                      className="sw-details-save-action"
                      loading={isSubmitting}
                      disabled={!dirty}
                      onClick={() => handleSubmit()}
                    >
                      Save
                    </Button>
                  </div>
                )}
              </div>

              <div className="sw-details-card-body">
                {editingSchedule ? (
                  <EventSchedule
                    values={values}
                    errors={errors}
                    touched={touched}
                    setTouched={setTouched}
                    setFieldValue={setFieldValue}
                    getError={getError}
                  />
                ) : (
                  <>
                    <div className="sw-details-schedule-type">
                      <div className="sw-details-schedule-type-icon">
                        {data.schedule_type === "recurring" ? (
                          <ReloadOutlined />
                        ) : (
                          <CalendarOutlined />
                        )}
                      </div>

                      <div className="sw-details-schedule-type-info">
                        <strong>{scheduleTypes[data.schedule_type]}</strong>

                        <span>{data.timezone}</span>
                      </div>

                      <Tag
                        color={
                          data.event_status_name === "Ongoing"
                            ? "green"
                            : "default"
                        }
                      >
                        {data.event_status_name}
                      </Tag>
                    </div>

                    {["once", "permanent"].includes(data.schedule_type) &&
                      renderDateSchedule()}

                    {data.schedule_type === "recurring" &&
                      renderRecurringSchedule()}

                    {["recurring", "irregular"].includes(data.schedule_type) &&
                      renderOccurrences()}
                  </>
                )}
              </div>
            </section>
          </div>
        );
      }}
    </Formik>
  );
};

/* ==========================================
   SCHEDULE INFORMATION ITEM
========================================== */

const ScheduleItem = ({ icon, label, value, description }) => (
  <div className="sw-details-schedule-item">
    <div className="sw-details-schedule-icon">{icon}</div>

    <div>
      <span>{label}</span>

      <strong>{value ?? "Not specified"}</strong>

      {description && <small>{description}</small>}
    </div>
  </div>
);
