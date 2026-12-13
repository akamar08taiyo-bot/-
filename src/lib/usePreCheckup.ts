import {useEffect, useState} from 'react';
import {getDocValue, setDocValue, subscribe} from './localDb';
import type {PreCheckup} from '../types';

const PATH = 'pre_checkup';

export const EMPTY_PRE_CHECKUP: PreCheckup = {checkup_date: null, checklist: {}, memo: ''};

const read = () => ({...EMPTY_PRE_CHECKUP, ...getDocValue<Partial<PreCheckup>>(PATH, {})});

export function usePreCheckup() {
  const [value, setValue] = useState<PreCheckup>(read);

  useEffect(() => {
    setValue(read());
    return subscribe(PATH, () => setValue(read()));
  }, []);

  function update(patch: Partial<PreCheckup>) {
    setDocValue(PATH, {...read(), ...patch});
  }

  return {preCheckup: value, updatePreCheckup: update};
}
