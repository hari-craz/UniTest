import { NavLink } from 'react-router-dom';
import Icon from '../ui/Icon.jsx';
import './BottomTabBar.css';

/** Phone navigation. `items` are real routes; `onMore` adds a "More" tab that opens a sheet. */
export default function BottomTabBar({ items, onMore, moreOpen }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {items.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.end} className="tab">
          <Icon name={i.icon} size={22} />
          <span>{i.label}</span>
        </NavLink>
      ))}
      {onMore && (
        <button type="button" className={`tab${moreOpen ? ' active' : ''}`} onClick={onMore} aria-haspopup="dialog" aria-expanded={!!moreOpen}>
          <Icon name="dots" size={22} />
          <span>More</span>
        </button>
      )}
    </nav>
  );
}
