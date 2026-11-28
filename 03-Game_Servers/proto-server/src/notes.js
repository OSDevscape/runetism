// "Noted" items (like Old School RuneScape): any item that cannot stack in the pack has a note version, id "note_<id>".
// A note stacks without limit in ONE pack slot. You make notes by taking items out of a chest with the Noted button on,
// and turn them back by putting the note into a chest. Note definitions are made on the fly, so the item list stays small.
export const NOTE_PREFIX = 'note_';
export const noteable = (def) => !!def && !def.stack && !def.noNote;
export function withNotes(items) {
  const made = {};
  return new Proxy(items, {
    get(target, key, recv) {
      if (typeof key === 'string' && key.startsWith(NOTE_PREFIX) && !(key in target)) {
        const base = target[key.slice(NOTE_PREFIX.length)];
        if (!noteable(base)) return undefined;
        return (made[key] ||= { id: key, name: base.name + ' (noted)', value: base.value, stack: true, noteOf: base.id, examine: 'A note for ' + base.name + '. Put it in a chest to get the real item back.' });
      }
      return Reflect.get(target, key, recv);
    },
  });
}
