import { useEffect, useState } from 'react';

// true once /images/<file> exists and loads as a real image
export default function usePhoto(file) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setOk(true);
    img.src = `/images/${file}`;
    return () => { img.onload = null; };
  }, [file]);
  return ok;
}
