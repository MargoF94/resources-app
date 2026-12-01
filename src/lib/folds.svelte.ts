// Which parents are unfolded in lists, remembered on this device.
import { loadPref, savePref } from './util';

class Folds {
  open = $state<Record<string, boolean>>(loadPref('open-parents', {}));

  toggle(id: string) {
    const { [id]: was, ...rest } = this.open;
    this.open = was ? rest : { ...rest, [id]: true };
    savePref('open-parents', this.open);
  }
}

export const folds = new Folds();
