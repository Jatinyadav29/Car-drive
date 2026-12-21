import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { showroomPaint } from './showroomPaint';
import { disposeCar } from './carAssets';

describe('model lifetime', () => {
  it('applies clearcoat just to paint and restores the original road material', () => {
    const paint = new MeshStandardMaterial({ name: 'Body', map: new Texture() });
    const glass = new MeshStandardMaterial({ name: 'Glass' });
    const mesh = new Mesh(new BoxGeometry(), [paint, glass]);
    const original = mesh.material;
    const restore = showroomPaint(mesh);
    expect(mesh.material[0]).toMatchObject({ clearcoat: 1, map: paint.map });
    expect(mesh.material[1]).toBe(glass);
    const disposed = vi.spyOn(mesh.material[0], 'dispose');
    restore();
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(mesh.material).toBe(original);
    disposeCar(mesh);
  });

  it('uses the same colour in the showroom and on the road without modifying the source', () => {
    const panel = new MeshStandardMaterial({ name: 'Material', color: '#550000' });
    const trim = new MeshStandardMaterial({ name: 'Plastics' });
    const mesh = new Mesh(new BoxGeometry(), [panel, trim]);
    for (const studio of [true, false]) {
      const restore = showroomPaint(mesh, 'audi-rs7-keyvany', '#12b694', studio);
      expect(mesh.material[0].color.getHexString()).toBe('12b694');
      expect(mesh.material[1]).toBe(trim);
      restore();
      expect(mesh.material[0]).toBe(panel);
      expect(panel.color.getHexString()).toBe('550000');
    }
    disposeCar(mesh);
  });

  it('releases shared textures, materials and geometry once per model', () => {
    const root = new Group();
    const geometry = new BoxGeometry();
    const map = new Texture();
    const paint = new MeshStandardMaterial({ map });
    const trim = new MeshStandardMaterial({ map });
    root.add(new Mesh(geometry, [paint, trim]), new Mesh(geometry, paint));
    const disposals = [geometry, map, paint, trim].map(item => vi.spyOn(item, 'dispose'));
    disposeCar(root);
    for (const dispose of disposals) expect(dispose).toHaveBeenCalledTimes(1);
  });
});
