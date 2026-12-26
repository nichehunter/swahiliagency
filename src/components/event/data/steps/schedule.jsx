"use client";

import {
  CalendarOutlined,
  ClockCircleOutlined,
  PlusOutlined,
  DeleteOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons";

import {
  Button,
  DatePicker,
  TimePicker,
  Select,
  InputNumber,
  Radio,
  Checkbox,
  Space,
} from "antd";

import dayjs from "dayjs";

import "@/styles/event/eventschedule.css";

const frequencies = [
  {
    value: "daily",
    label: "Daily",
  },
  {
    value: "weekly",
    label: "Weekly",
  },
  {
    value: "monthly",
    label: "Monthly",
  },
  {
    value: "yearly",
    label: "Yearly",
  },
];

const weekdays = [
  { label: "Mon", value: 0 },
  { label: "Tue", value: 1 },
  { label: "Wed", value: 2 },
  { label: "Thu", value: 3 },
  { label: "Fri", value: 4 },
  { label: "Sat", value: 5 },
  { label: "Sun", value: 6 },
];

const monthOptions = Array.from({ length: 12 }, (_, i) => ({
  value: i + 1,
  label: dayjs().month(i).format("MMMM"),
}));
const positionOptions = [
  "First",
  "Second",
  "Third",
  "Fourth",
  "Fifth",
  "Last",
].map((label, i) => ({ label, value: i === 5 ? -1 : i + 1 }));
const fullWeekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
].map((label, value) => ({ label, value }));
const emptyPattern = {
  recurrence_pattern: null,
  recurrence_scope: "month",
  month_day: null,
  month_of_year: null,
  weekday: null,
  weekday_position: null,
  recurrence_rule: "",
};

function previewDates(s) {
  if (!s.starts_on || !dayjs(s.starts_on).isValid()) return [];
  const start = dayjs(s.starts_on).startOf("day");
  const interval = Number(s.interval ?? 1);
  if (!Number.isInteger(interval) || interval < 1) return [];
  const result = [];
  const count = Math.min(5, s.occurrence_count ?? 5);
  const end = s.ends_on ? dayjs(s.ends_on).endOf("day") : null;
  const yearly = s.frequency === "yearly";
  const ordinal = s.weekday_position;
  const weekday = s.weekday;
  for (let i = 0; i < 4800 && result.length < count; i++) {
    let d;
    if (s.frequency === "daily") d = start.add(i * interval, "day");
    else if (s.frequency === "weekly") {
      d = start.add(i, "day");
      if (
        Math.floor((i + ((start.day() + 6) % 7)) / 7) % interval ||
        !s.weekdays?.includes((d.day() + 6) % 7)
      )
        continue;
    } else if (yearly || s.frequency === "monthly") {
      let a = yearly
        ? start.startOf("year").add(i * interval, "year")
        : start.startOf("month").add(i * interval, "month");
      if (
        yearly &&
        !(
          s.recurrence_pattern === "ordinal_weekday" &&
          s.recurrence_scope === "year"
        )
      ) {
        if (s.recurrence_pattern && !s.month_of_year) return [];
        a = a.month((s.month_of_year ?? start.month() + 1) - 1);
      }
      const b = a
        .endOf(
          yearly &&
            s.recurrence_pattern === "ordinal_weekday" &&
            s.recurrence_scope === "year"
            ? "year"
            : "month",
        )
        .startOf("day");
      if (s.recurrence_pattern === "last_day") d = b;
      else if (s.recurrence_pattern === "ordinal_weekday") {
        if (weekday == null || ordinal == null) return [];
        const target = (weekday + 1) % 7;
        d =
          ordinal === -1
            ? b.subtract((b.day() - target + 7) % 7, "day")
            : a.add(((target - a.day() + 7) % 7) + 7 * (ordinal - 1), "day");
        if (d.isAfter(b)) continue;
      } else {
        const day = s.recurrence_pattern ? s.month_day : start.date();
        if (!day) return [];
        if (day > a.daysInMonth()) continue;
        d = a.date(day);
      }
    } else return [];
    if (!d.isValid() || d.year() > 9999) break;
    if (end && d.isAfter(end)) break;
    if (!d.isBefore(start)) result.push(d);
  }
  return result;
}

const frequencyUnits = {
  daily: "day(s)",
  weekly: "week(s)",
  monthly: "month(s)",
  yearly: "year(s)",
};

const scheduleTypes = {
  once: {
    title: "One-time Event",
    description: "This event takes place once within a specific date and time.",
  },

  recurring: {
    title: "Recurring Event",
    description:
      "This event repeats automatically based on a defined schedule.",
  },

  irregular: {
    title: "Irregular Event",
    description:
      "This event takes place on multiple independently selected dates.",
  },

  permanent: {
    title: "Permanent Event",
    description:
      "This event remains available continuously, with an optional expiration date.",
  },
};

export const EventSchedule = ({
  values,
  errors,
  touched,
  setTouched,
  setFieldValue,
  getError,
}) => {
  const scheduleType = values.schedule_type || "once";

  const schedule = values.schedule || {};

  const occurrences = values.occurrences || [];

  const recurrenceEndType = schedule.ends_on
    ? "date"
    : schedule.occurrence_count != null
      ? "count"
      : "never";

  // =================================================
  // FIELD HELPERS
  // =================================================

  const getFieldClass = (field, baseClass = "sw-form-select") =>
    `${baseClass} ${getError(field) ? "sw-form-control-error" : ""}`;

  const renderError = (field) => {
    const error = getError(field);

    if (typeof error !== "string") return null;

    return <span className="sw-form-error">{error}</span>;
  };

  const touchField = (field) => {
    const parts = field.replace(/\[(\d+)\]/g, ".$1").split(".");

    const updateTouched = (current, index) => {
      if (index === parts.length) return true;

      const key = parts[index];

      const next = /^\d+$/.test(key)
        ? [...(Array.isArray(current) ? current : [])]
        : { ...(current || {}) };

      next[key] = updateTouched(current?.[key], index + 1);

      return next;
    };

    setTouched(updateTouched(touched, 0));
  };

  // =================================================
  // DATE HELPERS
  // =================================================

  const disabledPastDate = (current) => {
    return !!current && current.isBefore(dayjs(), "day");
  };

  const disabledEndDate = (current, startDate) => {
    if (!current) return false;
    if (disabledPastDate(current)) return true;

    return !!startDate && current.isBefore(dayjs(startDate), "day");
  };

  const handleStartDateChange = (value) => {
    setFieldValue("start_date", value);

    if (value && values.end_date && !dayjs(values.end_date).isAfter(value)) {
      setFieldValue("end_date", null);
    }
  };

  // =================================================
  // RECURRING EVENT HELPERS
  // =================================================

  const handleFrequencyChange = (value) => {
    const advanced = ["monthly", "yearly"].includes(value);
    setFieldValue("schedule", {
      ...schedule,
      ...emptyPattern,
      frequency: value,
      weekdays: value === "weekly" ? schedule.weekdays || [] : [],
      ...(advanced
        ? {
            recurrence_pattern: "specific_day",
            month_day: schedule.starts_on
              ? dayjs(schedule.starts_on).date()
              : 1,
            month_of_year:
              value === "yearly"
                ? schedule.starts_on
                  ? dayjs(schedule.starts_on).month() + 1
                  : 1
                : null,
          }
        : {}),
    });
  };

  const changePattern = (pattern, scope = "month") => {
    setFieldValue("schedule", {
      ...schedule,
      ...emptyPattern,
      weekdays: [],
      recurrence_pattern: pattern,
      recurrence_scope: scope,
      month_of_year:
        schedule.frequency === "yearly" && scope === "month"
          ? (schedule.month_of_year ?? 1)
          : null,
      month_day: pattern === "specific_day" ? (schedule.month_day ?? 1) : null,
      weekday: pattern === "ordinal_weekday" ? (schedule.weekday ?? 4) : null,
      weekday_position:
        pattern === "ordinal_weekday" ? (schedule.weekday_position ?? 1) : null,
    });
  };

  const patternSelect = (field, label, options) => (
    <div className="sw-form-field">
      <label>
        {label}
        <span>*</span>
      </label>
      <Select
        value={schedule[field] ?? undefined}
        options={options}
        placeholder={`Select ${label.toLowerCase()}`}
        className={getFieldClass(`schedule.${field}`)}
        classNames={{ popup: { root: "sw-form-select-dropdown" } }}
        onChange={(value) => setFieldValue(`schedule.${field}`, value)}
        onBlur={() => touchField(`schedule.${field}`)}
      />
      {renderError(`schedule.${field}`)}
    </div>
  );

  const renderPattern = () => {
    const yearly = schedule.frequency === "yearly";
    const pattern = schedule.recurrence_pattern;
    return (
      <div className="sw-recurrence-pattern mt-3">
        <h4>Recurrence pattern</h4>
        <Radio.Group
          className="sw-recurrence-options"
          value={pattern || "legacy"}
          onChange={(e) =>
            changePattern(e.target.value === "legacy" ? null : e.target.value)
          }
        >
          {!pattern && (
            <Radio value="legacy">
              Use recurrence start date (existing rule)
            </Radio>
          )}
          <Radio value="specific_day">
            Specific {yearly ? "date" : "day of month"}
          </Radio>
          <Radio value="ordinal_weekday">Specific weekday position</Radio>
          <Radio value="last_day">
            Last day of {yearly ? "selected month" : "month"}
          </Radio>
        </Radio.Group>
        {renderError("schedule.recurrence_pattern")}
        {yearly && pattern === "ordinal_weekday" && (
          <Radio.Group
            className="sw-recurrence-options"
            value={schedule.recurrence_scope || "month"}
            onChange={(e) => changePattern(pattern, e.target.value)}
          >
            <Radio value="month">Within a selected month</Radio>
            <Radio value="year">Within the entire year</Radio>
          </Radio.Group>
        )}
        {renderError("schedule.recurrence_scope")}
        <div className="sw-recurrence-fields">
          {yearly &&
            pattern &&
            schedule.recurrence_scope !== "year" &&
            patternSelect("month_of_year", "Month", monthOptions)}
          {pattern === "specific_day" &&
            patternSelect(
              "month_day",
              "Day of month",
              Array.from({ length: 31 }, (_, i) => ({
                value: i + 1,
                label: String(i + 1),
              })),
            )}
          {pattern === "ordinal_weekday" && (
            <>
              {patternSelect("weekday_position", "Position", positionOptions)}
              {patternSelect("weekday", "Weekday", fullWeekdays)}
            </>
          )}
        </div>
        <span className="sw-schedule-help">
          Dates that do not exist in a selected period are skipped.
        </span>
      </div>
    );
  };

  const renderPreview = () => {
    const dates = previewDates(schedule);
    const pattern = schedule.recurrence_pattern;
    const position = positionOptions.find(
      (o) => o.value === schedule.weekday_position,
    )?.label;
    const weekday = fullWeekdays.find(
      (o) => o.value === schedule.weekday,
    )?.label;
    const month = monthOptions.find(
      (o) => o.value === schedule.month_of_year,
    )?.label;
    const period =
      schedule.frequency === "yearly"
        ? schedule.recurrence_scope === "year"
          ? "year"
          : month || "selected month"
        : "month";
    const summary =
      pattern === "ordinal_weekday"
        ? `${position || "Selected"} ${weekday || "weekday"} of ${period}`
        : pattern === "last_day"
          ? `Last day of ${period}`
          : pattern === "specific_day"
            ? `Day ${schedule.month_day ?? "—"} of ${period}`
            : "Based on recurrence start date and selected frequency";
    return (
      <div className="sw-recurrence-preview mt-3">
        <h4>
          <CalendarOutlined /> Schedule preview
        </h4>
        <p>
          Repeat every {schedule.interval ?? 1}{" "}
          {frequencyUnits[schedule.frequency] || "period"}. {summary}.
        </p>
        {dates.length ? (
          <div className="sw-recurrence-dates">
            {dates.map((d) => (
              <div key={d.format("YYYY-MM-DD")}>
                <CalendarOutlined /> {d.format("dddd, DD MMM YYYY")}
              </div>
            ))}
          </div>
        ) : (
          <span className="sw-schedule-help">
            No matching dates in the preview range. Check your selections.
          </span>
        )}
        <span className="sw-schedule-help">
          First matching dates from the recurrence start. Server generation is
          authoritative.
        </span>
      </div>
    );
  };

  const handleRecurrenceStartChange = (value) => {
    setFieldValue("schedule.starts_on", value);

    if (
      value &&
      schedule.ends_on &&
      dayjs(schedule.ends_on)
        .startOf("day")
        .isBefore(dayjs(value).startOf("day"))
    ) {
      setFieldValue("schedule.ends_on", null);
    }
  };

  const handleRecurrenceEndType = (value) => {
    if (value === "never") {
      setFieldValue("schedule", {
        ...schedule,
        ends_on: null,
        occurrence_count: null,
      });
    }

    if (value === "date") {
      setFieldValue("schedule", {
        ...schedule,
        ends_on:
          schedule.ends_on || schedule.starts_on || dayjs().startOf("day"),
        occurrence_count: null,
      });
    }

    if (value === "count") {
      setFieldValue("schedule", {
        ...schedule,
        ends_on: null,
        occurrence_count: schedule.occurrence_count || 10,
      });
    }
  };

  // =================================================
  // IRREGULAR EVENT HELPERS
  // =================================================

  const handleAddOccurrence = () => {
    setFieldValue("occurrences", [
      ...occurrences,
      {
        start_datetime: null,
        end_datetime: null,
      },
    ]);
  };

  const handleRemoveOccurrence = (index) => {
    const updatedOccurrences = occurrences.filter(
      (_, itemIndex) => itemIndex !== index,
    );

    setFieldValue("occurrences", updatedOccurrences);

    const updatedTouched = Array.isArray(touched?.occurrences)
      ? touched.occurrences.filter((_, itemIndex) => itemIndex !== index)
      : [];

    setTouched(
      {
        ...touched,
        occurrences: updatedTouched,
      },
      false,
    );
  };

  const handleOccurrenceStartChange = (index, value) => {
    const updatedOccurrences = occurrences.map((item, itemIndex) => {
      if (itemIndex !== index) return item;

      return {
        ...item,
        start_datetime: value,

        end_datetime:
          value && item.end_datetime && !dayjs(item.end_datetime).isAfter(value)
            ? null
            : item.end_datetime,
      };
    });

    setFieldValue("occurrences", updatedOccurrences);
  };

  // =================================================
  // ONE-TIME EVENT
  // =================================================

  const renderOnceSchedule = () => (
    <>
      <div className="row">
        {/* START DATE */}

        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>
              Start Date & Time
              <span>*</span>
            </label>

            <DatePicker
              showTime={{
                format: "HH:mm",
              }}
              format="DD MMM YYYY HH:mm"
              value={values.start_date || null}
              placeholder="Select start date and time"
              disabledDate={disabledPastDate}
              className={getFieldClass("start_date")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={handleStartDateChange}
              onBlur={() => touchField("start_date")}
            />

            {renderError("start_date")}
          </div>
        </div>

        {/* END DATE */}

        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>
              End Date & Time
              <span>*</span>
            </label>

            <DatePicker
              showTime={{
                format: "HH:mm",
              }}
              format="DD MMM YYYY HH:mm"
              value={values.end_date || null}
              placeholder="Select end date and time"
              disabledDate={(current) =>
                disabledPastDate(current) ||
                disabledEndDate(current, values.start_date)
              }
              className={getFieldClass("end_date")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={(value) => setFieldValue("end_date", value)}
              onBlur={() => touchField("end_date")}
            />

            {renderError("end_date")}
          </div>
        </div>
      </div>

      <div className="sw-schedule-note mt-3">
        <InfoCircleOutlined />

        <span>
          The event will have one occurrence and will expire after its end date
          and time.
        </span>
      </div>
    </>
  );

  // =================================================
  // RECURRING EVENT
  // =================================================

  const renderRecurringSchedule = () => (
    <>
      {/* FREQUENCY AND INTERVAL */}

      <div className="row">
        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>
              Frequency
              <span>*</span>
            </label>

            <Select
              value={schedule.frequency || undefined}
              placeholder="Select frequency"
              options={frequencies}
              className={getFieldClass("schedule.frequency")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={handleFrequencyChange}
              onBlur={() => touchField("schedule.frequency")}
            />

            {renderError("schedule.frequency")}
          </div>
        </div>

        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>
              Repeat Every
              <span>*</span>
            </label>

            <Space.Compact className="sw-schedule-interval">
              <InputNumber
                min={1}
                precision={0}
                value={schedule.interval ?? 1}
                placeholder="Enter interval"
                className={getFieldClass("schedule.interval")}
                onChange={(value) => setFieldValue("schedule.interval", value)}
                onBlur={() => touchField("schedule.interval")}
              />

              <div className="sw-schedule-interval-addon">
                {frequencyUnits[schedule.frequency] || "day(s)"}
              </div>
            </Space.Compact>

            {renderError("schedule.interval")}
          </div>
        </div>
      </div>

      {/* WEEKDAYS */}

      {schedule.frequency === "weekly" && (
        <div className="row mt-3">
          <div className="col-12">
            <div className="sw-form-field">
              <label>
                Repeat On
                <span>*</span>
              </label>

              <div
                className={`sw-schedule-weekdays ${
                  getError("schedule.weekdays")
                    ? "sw-schedule-weekdays-error"
                    : ""
                }`}
              >
                <Checkbox.Group
                  value={schedule.weekdays || []}
                  onChange={(selectedDays) => {
                    setFieldValue(
                      "schedule.weekdays",
                      [...selectedDays].sort((a, b) => a - b),
                    );

                    touchField("schedule.weekdays");
                  }}
                >
                  {weekdays.map((day) => (
                    <Checkbox
                      key={day.value}
                      value={day.value}
                      className="sw-schedule-weekday"
                    >
                      {day.label}
                    </Checkbox>
                  ))}
                </Checkbox.Group>
              </div>

              {renderError("schedule.weekdays")}

              <span className="sw-schedule-help">
                Select the days on which the event takes place.
              </span>
            </div>
          </div>
        </div>
      )}

      {["monthly", "yearly"].includes(schedule.frequency) && renderPattern()}

      {/* RECURRENCE START DATE */}

      <div className="row mt-3">
        <div className="col-12">
          <div className="sw-form-field">
            <label>
              Recurrence Start Date
              <span>*</span>
            </label>

            <DatePicker
              format="DD MMM YYYY"
              value={schedule.starts_on || null}
              placeholder="Select recurrence start date"
              disabledDate={disabledPastDate}
              className={getFieldClass("schedule.starts_on")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={handleRecurrenceStartChange}
              onBlur={() => touchField("schedule.starts_on")}
            />

            {renderError("schedule.starts_on")}

            <span className="sw-schedule-help">
              {schedule.recurrence_pattern
                ? "The earliest date from which matching occurrences may start."
                : schedule.frequency === "monthly"
                  ? "The day of this date determines the monthly recurrence."
                  : schedule.frequency === "yearly"
                    ? "The month and day determine the yearly recurrence."
                    : "The date from which the recurrence rule begins."}
            </span>
          </div>
        </div>
      </div>

      {/* START AND END TIME */}

      <div className="row mt-3">
        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>
              Start Time
              <span>*</span>
            </label>

            <TimePicker
              format="HH:mm"
              value={schedule.start_time || null}
              placeholder="Select start time"
              className={getFieldClass("schedule.start_time")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={(value) => setFieldValue("schedule.start_time", value)}
              onBlur={() => touchField("schedule.start_time")}
            />

            {renderError("schedule.start_time")}
          </div>
        </div>

        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>
              End Time
              <span>*</span>
            </label>

            <TimePicker
              format="HH:mm"
              value={schedule.end_time || null}
              placeholder="Select end time"
              className={getFieldClass("schedule.end_time")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={(value) => setFieldValue("schedule.end_time", value)}
              onBlur={() => touchField("schedule.end_time")}
            />

            {renderError("schedule.end_time")}
          </div>
        </div>
      </div>

      {/* OCCURRENCE DURATION */}

      <div className="row mt-3">
        <div className="col-12">
          <div className="sw-form-field">
            <label>
              Occurrence Ends
              <span>*</span>
            </label>

            <Select
              value={
                Number(schedule.end_day_offset) > 1
                  ? "multiple"
                  : Number(schedule.end_day_offset || 0)
              }
              placeholder="Select occurrence duration"
              options={[
                {
                  value: 0,
                  label: "On the same day",
                },
                {
                  value: 1,
                  label: "On the next day",
                },
                {
                  value: "multiple",
                  label: "Multiple days later",
                },
              ]}
              className={getFieldClass("schedule.end_day_offset")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={(value) =>
                setFieldValue(
                  "schedule.end_day_offset",
                  value === "multiple" ? 2 : value,
                )
              }
              onBlur={() => touchField("schedule.end_day_offset")}
            />

            {renderError("schedule.end_day_offset")}

            <span className="sw-schedule-help">
              Select the next day for overnight events, or multiple days for
              continuous multi-day events.
            </span>
          </div>
        </div>
      </div>

      {/* MULTI-DAY DURATION */}

      {Number(schedule.end_day_offset) > 1 && (
        <div className="row mt-3">
          <div className="col-12">
            <div className="sw-form-field">
              <label>
                Days After Start Date
                <span>*</span>
              </label>

              <Space.Compact className="sw-schedule-interval">
                <InputNumber
                  min={2}
                  max={365}
                  precision={0}
                  value={schedule.end_day_offset}
                  placeholder="Enter number of days"
                  className={getFieldClass("schedule.end_day_offset")}
                  onChange={(value) =>
                    setFieldValue("schedule.end_day_offset", value)
                  }
                  onBlur={() => touchField("schedule.end_day_offset")}
                />
                <div className="sw-schedule-interval-addon">day(s)</div>
              </Space.Compact>

              {renderError("schedule.end_day_offset")}

              <span className="sw-schedule-help">
                For example, a Friday event ending on Sunday has a day offset of
                2.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* RECURRENCE TERMINATION */}

      <div className="row mt-3">
        <div className="col-12">
          <div className="sw-form-field">
            <label>
              Recurrence Ends
              <span>*</span>
            </label>

            <Radio.Group
              value={recurrenceEndType}
              className="sw-schedule-end-options"
              onChange={(event) => handleRecurrenceEndType(event.target.value)}
            >
              <Radio value="never">
                <div className="sw-schedule-radio-content">
                  <strong>Never</strong>

                  <span>Continue repeating without an expiration date.</span>
                </div>
              </Radio>

              <Radio value="date">
                <div className="sw-schedule-radio-content">
                  <strong>On a specific date</strong>

                  <span>
                    Stop generating occurrences after the selected date.
                  </span>
                </div>
              </Radio>

              <Radio value="count">
                <div className="sw-schedule-radio-content">
                  <strong>After occurrences</strong>

                  <span>Repeat a specified number of times.</span>
                </div>
              </Radio>
            </Radio.Group>
          </div>
        </div>
      </div>

      {/* RECURRENCE END DATE */}

      {recurrenceEndType === "date" && (
        <div className="row mt-3">
          <div className="col-12">
            <div className="sw-form-field">
              <label>
                Recurrence End Date
                <span>*</span>
              </label>

              <DatePicker
                format="DD MMM YYYY"
                allowClear={false}
                value={schedule.ends_on || null}
                placeholder="Select recurrence end date"
                disabledDate={(current) =>
                  disabledEndDate(current, schedule.starts_on)
                }
                className={getFieldClass("schedule.ends_on")}
                classNames={{
                  popup: {
                    root: "sw-form-select-dropdown",
                  },
                }}
                onChange={(value) => setFieldValue("schedule.ends_on", value)}
                onBlur={() => touchField("schedule.ends_on")}
              />

              {renderError("schedule.ends_on")}
            </div>
          </div>
        </div>
      )}

      {/* OCCURRENCE COUNT */}

      {recurrenceEndType === "count" && (
        <div className="row mt-3">
          <div className="col-12">
            <div className="sw-form-field">
              <label>
                Number of Occurrences
                <span>*</span>
              </label>

              <Space.Compact className="sw-schedule-interval">
                <InputNumber
                  min={1}
                  precision={0}
                  value={schedule.occurrence_count}
                  placeholder="Enter occurrence count"
                  className={getFieldClass("schedule.occurrence_count")}
                  onChange={(value) =>
                    setFieldValue("schedule.occurrence_count", value ?? 1)
                  }
                  onBlur={() => touchField("schedule.occurrence_count")}
                />
                <div className="sw-schedule-interval-addon">occurrence(s)</div>
              </Space.Compact>

              {renderError("schedule.occurrence_count")}
            </div>
          </div>
        </div>
      )}

      {renderPreview()}
      <div className="sw-schedule-note mt-3">
        <InfoCircleOutlined />

        <span>
          Event occurrences will be generated automatically based on this
          recurrence schedule.
        </span>
      </div>
    </>
  );

  // =================================================
  // IRREGULAR EVENT
  // =================================================

  const renderIrregularSchedule = () => (
    <>
      <div className="sw-schedule-occurrence-heading">
        <div>
          <h4>Event Occurrences</h4>

          <p>Add each date and time on which this event will take place.</p>
        </div>

        <span className="sw-schedule-occurrence-count">
          {occurrences.length}{" "}
          {occurrences.length === 1 ? "occurrence" : "occurrences"}
        </span>
      </div>

      {/* EMPTY OCCURRENCES */}

      {occurrences.length === 0 && (
        <div className="sw-schedule-empty">
          <CalendarOutlined />

          <h4>No occurrences added</h4>

          <p>
            Add at least one occurrence to define when this event will take
            place.
          </p>
        </div>
      )}

      {/* OCCURRENCE LIST */}

      <div className="sw-schedule-occurrences">
        {occurrences.map((occurrence, index) => {
          const startField = `occurrences[${index}].start_datetime`;

          const endField = `occurrences[${index}].end_datetime`;

          return (
            <div className="sw-schedule-occurrence" key={index}>
              <div className="sw-schedule-occurrence-header">
                <div className="sw-schedule-occurrence-title">
                  <div className="sw-schedule-occurrence-icon">
                    <CalendarOutlined />
                  </div>

                  <div>
                    <h5>Occurrence {index + 1}</h5>

                    <span>Event date and time</span>
                  </div>
                </div>

                <Button
                  type="text"
                  danger
                  htmlType="button"
                  icon={<DeleteOutlined />}
                  className="sw-schedule-remove-button"
                  onClick={() => handleRemoveOccurrence(index)}
                />
              </div>

              <div className="row">
                {/* OCCURRENCE START */}

                <div className="col-md-6 col-12">
                  <div className="sw-form-field">
                    <label>
                      Start Date & Time
                      <span>*</span>
                    </label>

                    <DatePicker
                      showTime={{
                        format: "HH:mm",
                      }}
                      format="DD MMM YYYY HH:mm"
                      value={occurrence.start_datetime || null}
                      placeholder="Select start date"
                      disabledDate={disabledPastDate}
                      className={getFieldClass(startField)}
                      classNames={{
                        popup: {
                          root: "sw-form-select-dropdown",
                        },
                      }}
                      onChange={(value) =>
                        handleOccurrenceStartChange(index, value)
                      }
                      onBlur={() => touchField(startField)}
                    />

                    {renderError(startField)}
                  </div>
                </div>

                {/* OCCURRENCE END */}

                <div className="col-md-6 col-12">
                  <div className="sw-form-field">
                    <label>
                      End Date & Time
                      <span>*</span>
                    </label>

                    <DatePicker
                      showTime={{
                        format: "HH:mm",
                      }}
                      format="DD MMM YYYY HH:mm"
                      value={occurrence.end_datetime || null}
                      placeholder="Select end date"
                      disabledDate={(current) =>
                        disabledPastDate(current) ||
                        disabledEndDate(current, occurrence.start_datetime)
                      }
                      className={getFieldClass(endField)}
                      classNames={{
                        popup: {
                          root: "sw-form-select-dropdown",
                        },
                      }}
                      onChange={(value) => setFieldValue(endField, value)}
                      onBlur={() => touchField(endField)}
                    />

                    {renderError(endField)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ADD OCCURRENCE */}

      <Button
        type="dashed"
        htmlType="button"
        icon={<PlusOutlined />}
        className="sw-schedule-add-button"
        onClick={handleAddOccurrence}
        block
      >
        Add Occurrence
      </Button>

      {renderError("occurrences")}

      <div className="sw-schedule-note mt-3">
        <InfoCircleOutlined />

        <span>
          Each occurrence is independent. You can add different dates and times
          without defining a recurrence pattern.
        </span>
      </div>
    </>
  );

  // =================================================
  // PERMANENT EVENT
  // =================================================

  const renderPermanentSchedule = () => (
    <>
      <div className="row">
        {/* OPTIONAL START DATE */}

        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>Available From</label>

            <DatePicker
              showTime={{
                format: "HH:mm",
              }}
              format="DD MMM YYYY HH:mm"
              value={values.start_date || null}
              placeholder="Available immediately"
              disabledDate={disabledPastDate}
              allowClear
              className={getFieldClass("start_date")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={handleStartDateChange}
              onBlur={() => touchField("start_date")}
            />

            {renderError("start_date")}

            <span className="sw-schedule-help">
              Leave empty to make the event available immediately after
              publication.
            </span>
          </div>
        </div>

        {/* OPTIONAL END DATE */}

        <div className="col-md-6 col-12">
          <div className="sw-form-field">
            <label>Available Until</label>

            <DatePicker
              showTime={{
                format: "HH:mm",
              }}
              format="DD MMM YYYY HH:mm"
              value={values.end_date || null}
              placeholder="No expiration date"
              allowClear
              disabledDate={(current) =>
                disabledPastDate(current) ||
                disabledEndDate(current, values.start_date)
              }
              className={getFieldClass("end_date")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={(value) => setFieldValue("end_date", value)}
              onBlur={() => touchField("end_date")}
            />

            {renderError("end_date")}

            <span className="sw-schedule-help">
              Leave empty if the event does not have an expiration date.
            </span>
          </div>
        </div>
      </div>

      <div className="sw-schedule-note mt-3">
        <InfoCircleOutlined />

        <span>
          Permanent events do not require recurrence schedules or individual
          occurrences. They remain available according to their publication
          status and availability dates.
        </span>
      </div>
    </>
  );

  // =================================================
  // MAIN RENDER
  // =================================================

  return (
    <div className="sw-form-step">
      <div className="sw-form-step-header">
        <div className="sw-form-step-header-icon">
          <CalendarOutlined />
        </div>

        <div>
          <h3>Event Schedule</h3>

          <p>Define when the event takes place and how often it occurs.</p>
        </div>
      </div>

      {/* SELECTED EVENT TYPE */}

      <div className="sw-schedule-type">
        <div className="sw-schedule-type-icon">
          <ClockCircleOutlined />
        </div>

        <div className="sw-schedule-type-content">
          <h4>{scheduleTypes[scheduleType]?.title}</h4>

          <p>{scheduleTypes[scheduleType]?.description}</p>
        </div>
      </div>

      {/* DYNAMIC EVENT SCHEDULE */}

      <div className="sw-schedule-content">
        {scheduleType === "once" && renderOnceSchedule()}

        {scheduleType === "recurring" && renderRecurringSchedule()}

        {scheduleType === "irregular" && renderIrregularSchedule()}

        {scheduleType === "permanent" && renderPermanentSchedule()}
      </div>

      {/* TIMEZONE */}

      <div className="row mt-3">
        <div className="col-12">
          <div className="sw-form-field">
            <label>
              Timezone
              <span>*</span>
            </label>

            <Select
              value={values.timezone || "Africa/Nairobi"}
              placeholder="Select timezone"
              options={[
                {
                  value: "Africa/Nairobi",
                  label: "East Africa Time (UTC+03:00)",
                },
              ]}
              className={getFieldClass("timezone")}
              classNames={{
                popup: {
                  root: "sw-form-select-dropdown",
                },
              }}
              onChange={(value) => setFieldValue("timezone", value)}
              onBlur={() => touchField("timezone")}
            />

            {renderError("timezone")}

            <span className="sw-schedule-help">
              {`All event dates and times are based on the event's local timezone.`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
