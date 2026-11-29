// Line icon set (24x24, drawn with strokes so they take the text colour).
const PATHS = {
 "dashboard": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"9\" rx=\"1.6\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"5\" rx=\"1.6\"/><rect x=\"14\" y=\"12\" width=\"7\" height=\"9\" rx=\"1.6\"/><rect x=\"3\" y=\"16\" width=\"7\" height=\"5\" rx=\"1.6\"/>",
 "workouts": "<path d=\"M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11\"/>",
 "nutrition": "<path d=\"M7 3v7a2.5 2.5 0 0 0 2.5 2.5V21M7 3v5M12 3v5M12 8a2.5 2.5 0 0 1-2.5 2.5\"/><path d=\"M18 3c-2.2 1.4-3.2 4-3.2 7.2H18V21\"/>",
 "progress": "<path d=\"M3 17l6-6 4 4 8-8\"/><path d=\"M15 7h6v6\"/>",
 "analytics": "<path d=\"M5 20V11M11 20V4M17 20v-6M2.5 20h19\"/>",
 "people": "<circle cx=\"9\" cy=\"8\" r=\"3.5\"/><path d=\"M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6\"/><path d=\"M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.2.8 3.5 2.7 3.5 5.7\"/>",
 "plan": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"1.2\"/>",
 "profile": "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7\"/>",
 "support": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"3.5\"/><path d=\"M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9\"/>",
 "settings": "<path d=\"M4 7h9M17 7h3M4 17h3M11 17h9\"/><circle cx=\"15\" cy=\"7\" r=\"2\"/><circle cx=\"9\" cy=\"17\" r=\"2\"/>",
 "bell": "<path d=\"M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z\"/><path d=\"M10 19a2 2 0 0 0 4 0\"/>",
 "logout": "<path d=\"M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12H9\"/>",
 "moon": "<path d=\"M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z\"/>",
 "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/>",
 "drop": "<path d=\"M12 3.2c3.4 4.2 5.8 7.1 5.8 10.1a5.8 5.8 0 0 1-11.6 0c0-3 2.4-5.9 5.8-10.1z\"/>",
 "more": "<circle cx=\"5\" cy=\"12\" r=\"1.4\" fill=\"currentColor\"/><circle cx=\"12\" cy=\"12\" r=\"1.4\" fill=\"currentColor\"/><circle cx=\"19\" cy=\"12\" r=\"1.4\" fill=\"currentColor\"/>",
 "check": "<path d=\"M5 12.5l4.5 4.5L19 7.5\"/>",
 "search": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M20 20l-3.5-3.5\"/>",
 "chev": "<path d=\"M9 6l6 6-6 6\"/>",
 "plus": "<path d=\"M12 5v14M5 12h14\"/>",
 "bug": "<rect x=\"8\" y=\"7\" width=\"8\" height=\"12\" rx=\"4\"/><path d=\"M12 7V4M8 11H4M16 11h4M8 16H4.5M16 16h3.5M9 4l1.5 2M15 4l-1.5 2\"/>",
 "help": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01\"/>",
 "chat": "<path d=\"M4 5h16v11H9l-5 4V5z\"/>",
 "lock": "<rect x=\"5\" y=\"11\" width=\"14\" height=\"9\" rx=\"2\"/><path d=\"M8 11V8a4 4 0 0 1 8 0v3\"/>",
 "download": "<path d=\"M12 4v11M7 11l5 5 5-5M5 20h14\"/>",
 "trash": "<path d=\"M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13\"/>",
 "camera": "<path d=\"M4 8h3l1.5-2h7L17 8h3v11H4z\"/><circle cx=\"12\" cy=\"13\" r=\"3.5\"/>",
 "flame": "<path d=\"M12 21c4 0 6.5-2.6 6.5-6 0-3-2-4.8-3-7-1 1.2-1.6 2-2.5 2.5C13 8 12.5 5.5 11 3.5 11 8 6 9.5 6 15c0 3.4 2.4 6 6 6z\"/>",
 "user-x": "<circle cx=\"10\" cy=\"8\" r=\"4\"/><path d=\"M3 20c0-3.6 3-6 7-6M16 15l5 5M21 15l-5 5\"/>",
 "menu": "<path d=\"M4 7h16M4 12h16M4 17h16\"/>",
 "megaphone": "<path d=\"M4 10v4h3l7 4V6L7 10H4zM17 9c1.2.8 2 2 2 3s-.8 2.2-2 3\"/>",
 "shield": "<path d=\"M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z\"/><path d=\"M9 12l2 2 4-4\"/>",
 "ticket": "<path d=\"M4 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h16v-2a2 2 0 0 1 0-4v0a2 2 0 0 0 0-4V6H4v2z\"/><path d=\"M14 6v12\" stroke-dasharray=\"2 2\"/>",
 "users": "<circle cx=\"9\" cy=\"8\" r=\"3.5\"/><path d=\"M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6\"/><path d=\"M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.2.8 3.5 2.7 3.5 5.7\"/>",
 "star": "<path d=\"M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.5 9.7l5.9-.9L12 3.5z\"/>",
 "mail": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2.5\"/><path d=\"M3.5 7l8.5 6 8.5-6\"/>",
 "x": "<path d=\"M6 6l12 12M18 6L6 18\"/>",
 "info": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 11v5M12 8h.01\"/>",
 "calendar": "<rect x=\"4\" y=\"5\" width=\"16\" height=\"15\" rx=\"2.5\"/><path d=\"M4 10h16M9 3v4M15 3v4\"/>"
};

export default function Icon({ name, size = 18, stroke = 1.7, className = '' }) {
  const d = PATHS[name] || PATHS.info;
  return (
    <svg className={`ic ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: d }} />
  );
}
