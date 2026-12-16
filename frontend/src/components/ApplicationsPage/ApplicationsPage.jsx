import { useEffect, useRef, useState } from "react";
import { applicationsApi } from "../../api/client.js";
import useDebouncedValue from "../../hooks/useDebouncedValue.js";
import { APPLICATION_STATUSES } from "../../utils/constants.js";
import ApplicationFilters from "../ApplicationFilters/ApplicationFilters.jsx";
import ApplicationForm from "../ApplicationForm/ApplicationForm.jsx";
import StatusBoard from "../StatusBoard/StatusBoard.jsx";
import "./ApplicationsPage.css";

const EMPTY_APPLICATION_FILTERS = {
  company: "",
  role: "",
  status: "",
  from: "",
  to: "",
};

export default function ApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [filters, setFilters] = useState(EMPTY_APPLICATION_FILTERS);
  const [error, setError] = useState("");
  // null = form closed, {} = adding a new one, an application = editing it
  const [editing, setEditing] = useState(null);
  // What a screen reader is told after a card moves or is deleted. Both
  // change the board somewhere other than where the key was pressed, so
  // without this they are silent.
  const [announcement, setAnnouncement] = useState("");
  const addButtonRef = useRef(null);
  // Where keyboard focus goes after the form closes: the Edit button of the
  // card that was being edited, or the Add button.
  const focusAfterClose = useRef(null);
  const debouncedFilters = useDebouncedValue(filters, 300);
  // Which filter set the current list was loaded for; while it differs
  // from the active filters, a request is in flight.
  const requestKey = JSON.stringify(debouncedFilters);
  const [loadedKey, setLoadedKey] = useState(null);
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let ignore = false;
    applicationsApi
      .list(JSON.parse(requestKey))
      .then((data) => {
        if (!ignore) {
          setApplications(data.applications);
          setError("");
        }
      })
      .catch((err) => !ignore && setError(err.message))
      .finally(() => !ignore && setLoadedKey(requestKey));
    return () => {
      ignore = true;
    };
  }, [requestKey]);

  useEffect(() => {
    if (editing || !focusAfterClose.current) return;
    const target = document.getElementById(focusAfterClose.current);
    (target || addButtonRef.current)?.focus();
    focusAfterClose.current = null;
  }, [editing]);

  function closeForm() {
    focusAfterClose.current = editing?._id ? `edit-${editing._id}` : "add";
    setEditing(null);
  }

  function replaceApplication(updated) {
    setApplications((current) =>
      current.map((a) => (a._id === updated._id ? updated : a)),
    );
  }

  async function handleSave(data) {
    if (editing._id) {
      const { application } = await applicationsApi.update(editing._id, data);
      replaceApplication(application);
    } else {
      const { application } = await applicationsApi.create(data);
      setApplications((current) => [application, ...current]);
    }
    closeForm();
  }

  async function handleStatusChange(id, status) {
    try {
      const { application } = await applicationsApi.setStatus(id, status);
      replaceApplication(application);
      // Covers the Move to buttons and a drop, since both land here.
      setAnnouncement(
        `${application.company} ${application.role} moved to ${status}.`,
      );
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(application) {
    const confirmed = window.confirm(
      `Delete your ${application.role} application at ${application.company}?`,
    );
    if (!confirmed) return;
    try {
      await applicationsApi.remove(application._id);
      setApplications((current) =>
        current.filter((a) => a._id !== application._id),
      );
      setAnnouncement(
        `${application.role} application at ${application.company} deleted.`,
      );
      // The deleted card (and its buttons) are gone, so keep focus nearby.
      if (editing?._id === application._id) closeForm();
      else addButtonRef.current?.focus();
    } catch (err) {
      setError(err.message);
    }
  }

  const visibleStatuses = filters.status
    ? [filters.status]
    : APPLICATION_STATUSES;

  return (
    <div className="page">
      <div className="applications-header">
        <h1>My Applications</h1>
        {!editing && (
          <button
            ref={addButtonRef}
            type="button"
            className="btn btn-primary"
            onClick={() => setEditing({})}
          >
            + Add application
          </button>
        )}
      </div>
      {/* Rendered on every pass, empty until there is something to say. A
          live region that is inserted at the same moment as its text is not
          reliably announced. */}
      <p className="visually-hidden" role="status">
        {announcement}
      </p>

      <p className="applications-count muted">
        {loading
          ? "Loading…"
          : `${applications.length} application${applications.length === 1 ? "" : "s"} shown`}
      </p>

      {editing && (
        <ApplicationForm
          key={editing._id || "new"}
          initialValues={editing._id ? editing : undefined}
          onSubmit={handleSave}
          onCancel={closeForm}
        />
      )}

      <ApplicationFilters
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(EMPTY_APPLICATION_FILTERS)}
      />

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      <p className="applications-hint muted">
        Drag a card to another column, or use its Move to buttons.
      </p>

      <StatusBoard
        applications={applications}
        statuses={visibleStatuses}
        onStatusChange={handleStatusChange}
        onEdit={(application) => {
          setEditing(application);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onDelete={handleDelete}
      />
    </div>
  );
}
