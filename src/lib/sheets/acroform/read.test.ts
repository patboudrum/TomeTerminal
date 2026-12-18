import { describe, expect, it } from 'vitest';
import { toFormField, type RawAnnotation } from './read';

// A page 100 pt high: PDF y points up, the page as shown has y pointing down.
const flip = ([x1, y1, x2, y2]: readonly number[]) => [x1!, 100 - y1!, x2!, 100 - y2!];

const widget = (over: Partial<RawAnnotation> = {}): RawAnnotation => ({
  subtype: 'Widget',
  fieldType: 'Tx',
  fieldName: 'Name',
  rect: [10, 70, 60, 90],
  ...over
});

describe('reading a form field', () => {
  it('puts the rectangle on the page as shown, whichever corner comes first', () => {
    expect(toFormField(widget(), 2, flip)?.rect).toEqual({ x: 10, y: 10, width: 50, height: 20 });
    expect(toFormField(widget({ rect: [60, 90, 10, 70] }), 0, flip)?.rect).toEqual({
      x: 10,
      y: 10,
      width: 50,
      height: 20
    });
    expect(toFormField(widget(), 2, flip)?.page).toBe(2);
  });

  it('keeps a hundredth of a point', () => {
    const field = toFormField(widget({ rect: [10.123456, 70, 60.987654, 90] }), 0, flip);
    expect(field?.rect.x).toBe(10.12);
    expect(field?.rect.width).toBe(50.86);
  });

  it('tells the kinds of field apart', () => {
    const type = (over: Partial<RawAnnotation>) => toFormField(widget(over), 0, flip)?.type;
    expect(type({})).toBe('text');
    expect(type({ multiLine: true })).toBe('multiline');
    expect(type({ fieldType: 'Ch' })).toBe('choice');
    expect(type({ fieldType: 'Btn', checkBox: true })).toBe('checkbox');
    expect(type({ fieldType: 'Btn', radioButton: true })).toBe('radio');
    expect(type({ fieldType: 'Btn', pushButton: true })).toBe('button');
    expect(type({ fieldType: 'Btn' })).toBe('button');
    expect(type({ fieldType: 'Sig' })).toBe('other');
    expect(type({ fieldType: undefined })).toBe('other');
  });

  it('reads the name, the tooltip, the alignment and the size', () => {
    const field = toFormField(
      widget({
        fieldName: ' Page1.Name[0] ',
        alternativeText: ' Character name ',
        textAlignment: 2,
        defaultAppearanceData: { fontSize: 11 },
        hidden: true
      }),
      0,
      flip
    );
    expect(field).toMatchObject({
      name: 'Page1.Name[0]',
      label: 'Character name',
      align: 'right',
      fontSize: 11,
      hidden: true
    });
  });

  it('has defaults for what a form leaves out', () => {
    const field = toFormField(
      widget({ fieldName: undefined, textAlignment: null, defaultAppearanceData: null }),
      0,
      flip
    );
    expect(field).toMatchObject({
      name: '',
      label: '',
      align: 'left',
      fontSize: null,
      hidden: false
    });
    // An alignment outside the three, and a size of 0 (auto) or less, are not taken.
    expect(toFormField(widget({ textAlignment: 7 }), 0, flip)?.align).toBe('left');
    expect(
      toFormField(widget({ defaultAppearanceData: { fontSize: 0 } }), 0, flip)?.fontSize
    ).toBeNull();
    expect(
      toFormField(widget({ defaultAppearanceData: { fontSize: Infinity } }), 0, flip)?.fontSize
    ).toBeNull();
    expect(toFormField(widget({ defaultAppearanceData: {} }), 0, flip)?.fontSize).toBeNull();
  });

  it('is not fooled by what is not a widget or has no place', () => {
    expect(toFormField({ subtype: 'Link', rect: [0, 0, 10, 10] }, 0, flip)).toBeNull();
    expect(toFormField(widget({ rect: undefined }), 0, flip)).toBeNull();
    expect(toFormField(widget({ rect: [1, 2, 3] }), 0, flip)).toBeNull();
    expect(toFormField(widget({ rect: [10, 70, 10, 90] }), 0, flip)).toBeNull();
    expect(toFormField(widget({ rect: [10, 70, 60, 70] }), 0, flip)).toBeNull();
    expect(toFormField(widget({ rect: [NaN, 70, 60, 90] }), 0, flip)).toBeNull();
    expect(toFormField(widget({ fieldName: 7, alternativeText: {} }), 0, flip)).toMatchObject({
      name: '',
      label: ''
    });
  });
});
