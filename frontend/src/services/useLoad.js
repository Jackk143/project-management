import { useEffect, useEffectEvent } from "react";

// Skip abandoned mounts and coalesce immediate changes of the selected resource.
export function useLoad(load, resource = "") {
    const start = useEffectEvent(load);
    useEffect(() => {
        const timer = setTimeout(() => start(), 0);
        return () => clearTimeout(timer);
    }, [resource]);
}
