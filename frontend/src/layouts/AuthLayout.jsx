import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Brand } from "../components/Sidebar.jsx";

const stories = [
    ["One place for every project.", "Plan work, assign tasks and track progress together."],
    ["A clear view of your week.", "Check deadlines and finish tasks right from your dashboard."],
    ["A shared space for your team.", "Invite collaborators, share files and keep decisions next to the work."]
];

export default function AuthLayout({ children, title, subtitle }) {
    const [slide, setSlide] = useState(0);
    return <main className="access">
        <section className="access-body">
            <Brand />
            <div className="access-form">
                <h1>{title}</h1><p>{subtitle}</p>
                {children}
            </div>
            <small>&copy; {new Date().getFullYear()} ProjectFlow</small>
        </section>
        <aside className="vista" aria-label="ProjectFlow features" style={{"--pan": [52, 24, 79][slide] + "%"}}>
            <div className="vista-copy" key={slide} aria-live="polite">
                <h2>{stories[slide][0]}</h2>
                <p>{stories[slide][1]}</p>
            </div>
            <div className="vista-nav">
                {stories.map(([heading], i) => <button key={heading} aria-label={heading} aria-pressed={slide===i} onClick={() => setSlide(i)}><i/></button>)}
                <button className="vista-arrow" aria-label="Previous feature" onClick={() => setSlide((slide+2)%3)}><ArrowLeft size={17}/></button>
                <button className="vista-arrow" aria-label="Next feature" onClick={() => setSlide((slide+1)%3)}><ArrowRight size={17}/></button>
            </div>
        </aside>
    </main>;
}
