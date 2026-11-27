import { imgUrl } from '../api/client';

export default function Avatar({ person, size = 44 }) {
  return (
    <span className="pp-avatar" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {person.profilePicture ? <img src={imgUrl(person.profilePicture)} alt="" /> : (person.name || '?')[0].toUpperCase()}
    </span>
  );
}
