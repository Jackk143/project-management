import { useState } from "react";

export function ProjectDates({ project }) {
    const [start, setStart] = useState(project?.startDate || "");
    return (
        <div className="project-dates">
            <label>Start date
                <input type="date" name="startDate" value={start} max="9999-12-31"
                    onChange={event => setStart(event.target.value)} />
            </label>
            <label>End date
                <input type="date" name="endDate" min={start || undefined}
                    max="9999-12-31" defaultValue={project?.endDate || ""} />
            </label>
        </div>
    );
}

const formatter = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export function ProjectSchedule({ project }) {
    const { startDate, endDate } = project || {};
    if (!startDate && !endDate) return null;
    const start = startDate && formatter.format(new Date(startDate));
    const end = endDate && formatter.format(new Date(endDate));
    return (
        <p className="project-schedule">
            {start && end ? start + " to " + end : start ? "Starts " + start : "Ends " + end}
        </p>
    );
}
