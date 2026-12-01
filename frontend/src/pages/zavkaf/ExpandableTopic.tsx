import { useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

export function ExpandableTopic({ title }: { title?: string }) {
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const measure = useRef<HTMLDivElement>(null);

  const text = title ?? "Нет данных";

  useLayoutEffect(() => {
    const element = measure.current;
    if (!element) return;
    const update = () => setOverflow(element.scrollWidth > element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text]);

  return (
    <div className="zd-topic-wrap">
      <div ref={measure} className="zd-truncate zd-measure" aria-hidden="true">
        {text}
      </div>
      <div
        className={expanded && overflow ? "zd-topic-expanded" : "zd-truncate"}
      >
        {text}
      </div>
      {overflow && (
        <button
          type="button"
          className="zd-expand"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "Свернуть" : "Развернуть"}{" "}
          {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>
      )}
    </div>
  );
}
