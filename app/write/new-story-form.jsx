'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { saveStory } from '../actions';
import BodyPriceFields from './body-price-fields';

export default function NewStoryForm({ children }) {
  const [format, setFormat] = useState('single');
  return <form action={saveStory} className="form-stack">
    <label>Бүтээлийн хэлбэр
      <select name="format" value={format} onChange={(event) => setFormat(event.target.value)}>
        <option value="single">Нэг удаагийн бүтээл</option>
        <option value="series">Бүлэгтэй цуврал</option>
      </select>
    </label>
    {children}
    <div className="form-stack story-body-fields" hidden={format !== 'single'}>
      <fieldset disabled={format !== 'single'}><BodyPriceFields /></fieldset>
      <div className="row">
        <button className="button button-outline" name="mode" value="draft" disabled={format !== 'single'}>Ноорог хадгалах</button>
        <button className="button" name="mode" value="publish" disabled={format !== 'single'}>Нийтлэх</button>
      </div>
    </div>
    {format === 'series' && <button className="button">Үүсгээд бүлэг бичих <ArrowRight size={17} /></button>}
  </form>;
}
