import { useState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail, UserRound, AtSign } from "lucide-react";

export default function Input({ label, type="text", name, value, onChange, placeholder="", required=false }) {
    const [shown, toggle] = useState(false);
    const Icon = { email:Mail, password:LockKeyhole, name:UserRound, username:AtSign }[name];
    const Reveal = shown ? EyeOff : Eye;
    return <div className="ui-input-group">
        {label && <label htmlFor={name}>{label}</label>}
        <div className="input-control">
            {Icon && <Icon className="field-icon" size={18}/>}
            <input id={name} type={type === "password" && shown ? "text" : type} name={name} value={value}
                onChange={onChange} placeholder={placeholder} required={required}/>
            {type === "password" && <button type="button" className="icon-btn" aria-label={shown ? "Hide password" : "Show password"} onClick={() => toggle(!shown)}><Reveal size={18}/></button>}
        </div>
    </div>;
}
