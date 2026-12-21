import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { CAMERA, MENU_CAMERA } from '../config';
import { game } from '../engine/game';
import { clamp, damp } from '../engine/math';
import { useGameStore } from '../state/store';

const RAD = Math.PI / 180;
const desired = new THREE.Vector3();
const look = new THREE.Vector3();

/** Narrow screens need a wider vertical FOV to keep the road in view. */
function minVerticalFov(aspect: number) {
  return (2 * Math.atan(Math.tan((CAMERA.minHorizontalFov * RAD) / 2) / aspect)) / RAD;
}

export function CameraRig() {
  const lookAt = useRef(new THREE.Vector3(0, 1, -10));
  const wasGarage = useRef(false);
  const orbit = useRef(0);

  useFrame(({ camera, size }, rawDt) => {
    const cam = camera as THREE.PerspectiveCamera;
    const dt = Math.min(rawDt, 0.05);
    const { settings, phase } = useGameStore.getState();
    const p = game.player;
    const aspect = size.width / Math.max(size.height, 1);
    const portrait = clamp((1.3 - aspect) / 0.8, 0, 1);
    const speedFrac = clamp(p.speed / game.capabilities.topSpeed, 0, 1);

    let follow: number;
    if (phase === 'garage') {
      wasGarage.current = true;
      cam.fov = 34;
      // Fit the whole swept diameter. Reserve more vertical room on phones.
      const distance = Math.max(10.45, 11.5 / aspect);
      cam.position.set(0, 0.8 + distance * 0.23, distance);
      cam.lookAt(0, 0.78 - distance * (aspect < 0.9 ? 0.025 : 0.051), 0);
      cam.updateProjectionMatrix();
      return;
    }
    if (phase === 'menu') {
      orbit.current += dt * MENU_CAMERA.orbitSpeed;
      const r = MENU_CAMERA.orbitRadius + portrait * MENU_CAMERA.portraitRadiusBonus;
      const a = Math.PI * 0.8 + Math.sin(orbit.current) * 0.9;
      desired.set(p.x + Math.sin(a) * r, MENU_CAMERA.height + portrait, Math.cos(a) * r);
      look.set(p.x, MENU_CAMERA.lookHeight, 0);
      follow = MENU_CAMERA.follow;
    } else {
      const v = CAMERA[settings.camera];
      const chase = settings.camera === 'chase';
      const distance = v.distance + (chase ? portrait * CAMERA.portraitDistanceBonus : 0);
      const height = v.height + (chase ? portrait * CAMERA.portraitHeightBonus : 0);
      desired.set(p.x * v.xFollow, height, distance);
      look.set(p.x * (chase ? 0.4 : 1) + p.steer * 0.6, v.lookHeight, -v.lookAhead);
      follow = v.follow;
      if (!settings.reducedMotion) {
        const shake = p.shake * CAMERA.shakeAmount;
        desired.x += Math.sin(game.time * 53) * shake;
        desired.y += Math.cos(game.time * 47) * shake * 0.6;
        desired.y += Math.sin(game.time * 31) * CAMERA.speedJitter * speedFrac;
      }
    }

    if (wasGarage.current) {
      cam.position.copy(desired);
      lookAt.current.copy(look);
      cam.fov = CAMERA.fovBase;
      wasGarage.current = false;
    }
    const k = 1 - Math.exp(-follow * dt);
    cam.position.lerp(desired, k);
    lookAt.current.lerp(look, 1 - Math.exp(-8 * dt));
    cam.lookAt(lookAt.current);
    if (phase !== 'menu' && settings.camera === 'chase') cam.rotateZ(-p.steer * CAMERA.steerRoll);

    const speedFov = settings.reducedMotion ? 0 : CAMERA.fovSpeedBonus * speedFrac * speedFrac;
    const nitroFov = p.boosting && !settings.reducedMotion ? CAMERA.fovNitroBonus : 0;
    const target = Math.min(CAMERA.maxFov, Math.max(CAMERA.fovBase + speedFov + nitroFov, minVerticalFov(aspect)));
    cam.fov = damp(cam.fov, target, CAMERA.fovResponse, dt);
    cam.updateProjectionMatrix();
  });

  return null;
}
