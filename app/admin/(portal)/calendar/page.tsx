"use client";

import { useState, useEffect, useCallback } from "react";
import { DayPicker } from "react-day-picker";
import { format, isSameDay, parseISO, startOfMonth, endOfMonth } from "date-fns";

const BRANDS = [
  { key: "", label: "All Brands" },
  { key: "cleanguys", label: "Clean Guys" },
  { key: "almashauto", label: "Almash Auto" },
  { key: "adrunners", label: "Ad Runners" },
  { key: "buybackprogram", label: "BuyBack Program" },
  { key: "zillions", label: "Zillions" },
];

const EVENT_TYPES = [
  { key: "meeting", label: "Meeting", color: "bg-blue-500" },
  { key: "booking", label: "Booking", color: "bg-purple-500" },
  { key: "inquiry", label: "Inquiry", color: "bg-yellow-500" },
  { key: "fulfillment_deadline", label: "Fulfillment Deadline", color: "bg-red-500" },
  { key: "reminder", label: "Reminder", color: "bg-orange-500" },
  { key: "other", label: "Other", color: "bg-zinc-500" },
];

interface CalendarEvent {
  id: string;
  source: string | null;
  title: string;
  description: string | null;
  event_type: string;
  start_at: string;
  end_at: string | null;
  all_day: boolean;
  contact_id: string | null;
  created_at: string;
}

const EMPTY_FORM = {
  source: "",
  title: "",
  description: "",
  event_type: "meeting",
  start_at: "",
  end_at: "",
  all_day: false,
};

function eventTypeInfo(type: string) {
  return EVENT_TYPES.find((t) => t.key === type) ?? EVENT_TYPES[EVENT_TYPES.length - 1];
}

function brandLabel(source: string | null) {
  return BRANDS.find((b) => b.key === (source ?? ""))?.label ?? source ?? "All Brands";
}

export default function CalendarPage() {
  const [selectedDay, setSelectedDay] = useState<Date>(new Date());
  const [month, setMonth] = useState<Date>(new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSource, setFilterSource] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    const from = startOfMonth(month).toISOString();
    const to = endOfMonth(month).toISOString();
    const params = new URLSearchParams({ from, to });
    if (filterSource) params.set("source", filterSource);
    const res = await fetch(`/api/admin/calendar?${params}`);
    const data = await res.json();
    setEvents(data.events ?? []);
    setLoading(false);
  }, [month, filterSource]);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  const eventsOnDay = (day: Date) =>
    events.filter((e) => isSameDay(parseISO(e.start_at), day));

  const selectedDayEvents = eventsOnDay(selectedDay);

  // Days with events (for calendar modifiers)
  const daysWithEvents = events.map((e) => parseISO(e.start_at));

  function openNew(day?: Date) {
    setIsNew(true);
    setSelectedEvent(null);
    const d = day ?? selectedDay;
    const dateStr = format(d, "yyyy-MM-dd");
    setForm({ ...EMPTY_FORM, start_at: `${dateStr}T09:00`, end_at: `${dateStr}T10:00`, source: filterSource });
    setSaveMsg("");
  }

  function openEvent(event: CalendarEvent) {
    setSelectedEvent(event);
    setIsNew(false);
    setForm({
      source: event.source ?? "",
      title: event.title,
      description: event.description ?? "",
      event_type: event.event_type,
      start_at: event.start_at.slice(0, 16),
      end_at: event.end_at ? event.end_at.slice(0, 16) : "",
      all_day: event.all_day,
    });
    setSaveMsg("");
  }

  function closePanel() {
    setSelectedEvent(null);
    setIsNew(false);
  }

  async function handleSave() {
    setSaving(true);
    setSaveMsg("");
    const payload = {
      source: form.source || null,
      title: form.title,
      description: form.description || null,
      event_type: form.event_type,
      start_at: form.start_at,
      end_at: form.end_at || null,
      all_day: form.all_day,
    };

    if (isNew) {
      const res = await fetch("/api/admin/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Created");
        setIsNew(false);
        setSelectedEvent(data.event);
        await fetchEvents();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    } else if (selectedEvent) {
      const res = await fetch("/api/admin/calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedEvent.id, ...payload }),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("Saved");
        setSelectedEvent(data.event);
        await fetchEvents();
      } else {
        setSaveMsg(data.error ?? "Error");
      }
    }
    setSaving(false);
    setTimeout(() => setSaveMsg(""), 3000);
  }

  async function handleDelete() {
    if (!selectedEvent || !confirm("Delete this event?")) return;
    await fetch("/api/admin/calendar", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selectedEvent.id }),
    });
    closePanel();
    await fetchEvents();
  }

  // Upcoming events (next 7 days)
  const now = new Date();
  const upcoming = events
    .filter((e) => parseISO(e.start_at) >= now)
    .slice(0, 8);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Calendar</h1>
          <p className="text-zinc-400 text-sm">{events.length} event{events.length !== 1 ? "s" : ""} this month</p>
        </div>
        <button
          onClick={() => openNew()}
          className="bg-white text-zinc-900 text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-zinc-100 transition-colors"
        >
          + New event
        </button>
      </div>

      {/* Brand filter */}
      <div className="flex flex-wrap gap-2">
        {BRANDS.map((b) => (
          <button
            key={b.key}
            onClick={() => setFilterSource(b.key)}
            className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${
              filterSource === b.key
                ? "bg-zinc-700 text-white"
                : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      <div className="flex gap-4 flex-wrap lg:flex-nowrap">
        {/* Left: calendar + upcoming */}
        <div className="flex flex-col gap-4 w-full lg:w-auto">
          {/* Month calendar */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <style>{`
              .rdp { --rdp-accent-color: #fff; --rdp-background-color: #3f3f46; color: #e4e4e7; }
              .rdp-day_selected { background-color: #52525b !important; color: white !important; }
              .rdp-button:hover:not([disabled]):not(.rdp-day_selected) { background-color: #3f3f46; }
              .rdp-head_cell { color: #71717a; font-size: 0.75rem; }
              .rdp-caption_label { color: white; font-weight: 600; }
              .rdp-nav_button { color: #a1a1aa; }
              .rdp-day { color: #d4d4d8; }
              .rdp-day_today { border: 1px solid #71717a !important; }
              .has-event::after { content: ''; display: block; width: 4px; height: 4px; background: #60a5fa; border-radius: 50%; margin: 0 auto; margin-top: -2px; }
            `}</style>
            <DayPicker
              mode="single"
              selected={selectedDay}
              onSelect={(d) => d && setSelectedDay(d)}
              month={month}
              onMonthChange={setMonth}
              modifiers={{ hasEvent: daysWithEvents }}
              modifiersClassNames={{ hasEvent: "has-event" }}
            />
          </div>

          {/* Upcoming events */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <h2 className="text-sm font-medium text-zinc-300 mb-3">Upcoming</h2>
            {upcoming.length === 0 ? (
              <p className="text-zinc-500 text-xs">No upcoming events</p>
            ) : (
              <div className="space-y-2">
                {upcoming.map((e) => {
                  const typeInfo = eventTypeInfo(e.event_type);
                  return (
                    <button
                      key={e.id}
                      onClick={() => { setSelectedDay(parseISO(e.start_at)); openEvent(e); }}
                      className="w-full text-left flex items-start gap-2 hover:bg-zinc-800/50 -mx-2 px-2 py-1.5 rounded-lg transition-colors"
                    >
                      <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${typeInfo.color}`} />
                      <div className="min-w-0">
                        <p className="text-xs text-white truncate">{e.title}</p>
                        <p className="text-xs text-zinc-500">
                          {format(parseISO(e.start_at), "MMM d, h:mm a")}
                          {e.source && ` · ${brandLabel(e.source)}`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Center: selected day events */}
        <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl p-4 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium text-white">
              {format(selectedDay, "EEEE, MMMM d")}
            </h2>
            <button
              onClick={() => openNew(selectedDay)}
              className="text-xs text-zinc-400 hover:text-white transition-colors"
            >
              + Add event
            </button>
          </div>

          {loading && <p className="text-zinc-500 text-sm">Loading…</p>}

          {!loading && selectedDayEvents.length === 0 && (
            <div className="text-center py-12">
              <p className="text-zinc-600 text-sm">No events on this day</p>
              <button
                onClick={() => openNew(selectedDay)}
                className="mt-2 text-xs text-zinc-500 hover:text-zinc-300 underline transition-colors"
              >
                Add one
              </button>
            </div>
          )}

          <div className="space-y-2">
            {selectedDayEvents.map((e) => {
              const typeInfo = eventTypeInfo(e.event_type);
              return (
                <button
                  key={e.id}
                  onClick={() => openEvent(e)}
                  className={`w-full text-left bg-zinc-800/60 hover:bg-zinc-800 rounded-lg p-3 transition-colors border ${
                    selectedEvent?.id === e.id ? "border-zinc-600" : "border-transparent"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0 ${typeInfo.color}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-white font-medium">{e.title}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-zinc-400">
                          {e.all_day ? "All day" : format(parseISO(e.start_at), "h:mm a")}
                          {e.end_at && !e.all_day && ` – ${format(parseISO(e.end_at), "h:mm a")}`}
                        </span>
                        <span className="text-xs text-zinc-600">{typeInfo.label}</span>
                        {e.source && <span className="text-xs text-zinc-600">{brandLabel(e.source)}</span>}
                      </div>
                      {e.description && (
                        <p className="text-xs text-zinc-500 mt-1 truncate">{e.description}</p>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: create/edit panel */}
        {(selectedEvent || isNew) && (
          <div className="w-80 flex-shrink-0 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <span className="text-sm font-medium text-white">
                {isNew ? "New Event" : selectedEvent?.title}
              </span>
              <div className="flex items-center gap-2">
                {saveMsg && (
                  <span className={`text-xs ${saveMsg === "Saved" || saveMsg === "Created" ? "text-green-400" : "text-red-400"}`}>{saveMsg}</span>
                )}
                {!isNew && (
                  <button onClick={handleDelete} className="text-xs text-zinc-500 hover:text-red-400 transition-colors">Delete</button>
                )}
                <button onClick={closePanel} className="text-zinc-500 hover:text-white text-xs transition-colors">✕</button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <Field label="Title *">
                <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Event title" className={inputCls} />
              </Field>
              <Field label="Type">
                <select value={form.event_type} onChange={(e) => setForm((f) => ({ ...f, event_type: e.target.value }))} className={inputCls}>
                  {EVENT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </Field>
              <Field label="Brand">
                <select value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))} className={inputCls}>
                  {BRANDS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                </select>
              </Field>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.all_day} onChange={(e) => setForm((f) => ({ ...f, all_day: e.target.checked }))} className="w-4 h-4 rounded" />
                <span className="text-sm text-zinc-300">All day</span>
              </label>
              {!form.all_day && (
                <>
                  <Field label="Start">
                    <input type="datetime-local" value={form.start_at} onChange={(e) => setForm((f) => ({ ...f, start_at: e.target.value }))} className={inputCls} />
                  </Field>
                  <Field label="End">
                    <input type="datetime-local" value={form.end_at} onChange={(e) => setForm((f) => ({ ...f, end_at: e.target.value }))} className={inputCls} />
                  </Field>
                </>
              )}
              {form.all_day && (
                <Field label="Date">
                  <input type="date" value={form.start_at.slice(0, 10)} onChange={(e) => setForm((f) => ({ ...f, start_at: e.target.value }))} className={inputCls} />
                </Field>
              )}
              <Field label="Description">
                <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows={3} className={`${inputCls} resize-none`} placeholder="Notes or details…" />
              </Field>
            </div>

            <div className="p-4 border-t border-zinc-800">
              <button
                onClick={handleSave}
                disabled={saving || !form.title || !form.start_at}
                className="w-full bg-white text-zinc-900 text-sm font-medium py-2 rounded-lg hover:bg-zinc-100 disabled:opacity-50 transition-colors"
              >
                {saving ? "Saving…" : isNew ? "Create Event" : "Save Changes"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const inputCls = "w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-zinc-400 mb-1">{label}</label>
      {children}
    </div>
  );
}
