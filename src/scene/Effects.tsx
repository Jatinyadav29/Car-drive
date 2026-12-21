import { useFrame, useThree } from '@react-three/fiber';
import {
  BlendFunction,
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { EFFECTS } from '../config';
import { game } from '../engine/game';
import { clamp, damp } from '../engine/math';
import { useGameStore } from '../state/store';

const speedBlurShader = /* glsl */ `
  uniform float strength;
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 dir = uv - vec2(0.5, 0.45);
    float edge = smoothstep(0.1, 0.75, length(dir));
    vec2 stepv = dir * strength * edge * 0.04;
    vec4 acc = inputColor;
    for (int i = 1; i < 8; i++) {
      acc += texture2D(inputBuffer, uv - stepv * float(i));
    }
    outputColor = acc / 8.0;
  }
`;

/** Radial "zoom" blur towards the screen edges that grows with speed. */
class SpeedBlurEffect extends Effect {
  constructor() {
    super('SpeedBlurEffect', speedBlurShader, {
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map([['strength', new THREE.Uniform(0)]]),
    });
  }
}

export function Effects({ bloom, motionBlur, multisampling }: { bloom: boolean; motionBlur: boolean; multisampling: number }) {
  const { gl, scene, camera, size } = useThree();

  const pipeline = useMemo(() => {
    const composer = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling });
    composer.addPass(new RenderPass(scene, camera));
    const effects: Effect[] = [];
    if (bloom) {
      effects.push(
        new BloomEffect({
          intensity: EFFECTS.bloomIntensity,
          luminanceThreshold: EFFECTS.bloomThreshold,
          luminanceSmoothing: EFFECTS.bloomSmoothing,
          mipmapBlur: true,
        }),
      );
    }
    effects.push(new VignetteEffect({ darkness: EFFECTS.vignetteDarkness, offset: 0.3, blendFunction: BlendFunction.NORMAL }));
    effects.push(new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }));
    composer.addPass(new EffectPass(camera, ...effects));
    let blur: SpeedBlurEffect | null = null;
    if (motionBlur) {
      blur = new SpeedBlurEffect();
      composer.addPass(new EffectPass(camera, blur));
    }
    return { composer, blur };
  }, [gl, scene, camera, bloom, motionBlur, multisampling]);

  useEffect(() => {
    // The composer applies tone mapping itself.
    const prev = gl.toneMapping;
    gl.toneMapping = THREE.NoToneMapping;
    return () => {
      gl.toneMapping = prev;
      pipeline.composer.dispose();
    };
  }, [gl, pipeline]);

  useEffect(() => {
    pipeline.composer.setSize(size.width, size.height);
  }, [pipeline, size]);

  useFrame((_, dt) => {
    if (pipeline.blur) {
      const p = game.player;
      const reduced = useGameStore.getState().settings.reducedMotion;
      const frac = clamp(p.speed / game.capabilities.topSpeed, 0, 1);
      const target = reduced ? 0 : clamp((frac - EFFECTS.blurStart) / (1 - EFFECTS.blurStart), 0, 1) * EFFECTS.blurMax * (p.boosting ? EFFECTS.blurNitroBoost : 1);
      const blur = pipeline.blur.uniforms.get('strength')!;
      blur.value = damp(blur.value as number, target, 4, Math.min(dt, 0.05));
    }
    pipeline.composer.render(dt);
  }, 1);

  return null;
}
