import { categories, coverOptions, covers } from '../../lib/catalog.mjs';
import { Cover } from '../components';

export default function StoryFields({ story }) {
  return <>
    <label>Бүтээлийн гарчиг<input name="title" maxLength={100} required defaultValue={story?.title} placeholder="Бүтээлийнхээ нэрийг бичээрэй" /></label>
    <label>Төрөл<select name="category" defaultValue={story?.category}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
    <label>Товч танилцуулга <small>Сонголттой</small><textarea name="summary" maxLength={500} rows={3} defaultValue={story?.summary} /></label>
    <fieldset className="cover-picker"><legend>Хавтас</legend>
      {covers.map((cover) => <label key={cover}>
        <Cover cover={cover} />
        <span className="cover-option-name"><input type="radio" name="cover" value={cover} defaultChecked={(story?.cover ?? covers[0]) === cover} />{coverOptions[cover].name}</span>
      </label>)}
    </fieldset>
  </>;
}
