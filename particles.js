// Partículas: poeira das rodas, fumaça de curva, faíscas do nitro, impacto de pouso e clima de cada pista.
const Particles = (() => {
    const DUST = { canyon: 0xd9a066, coast: 0xf1dcae, nebula: 0x8b6fe0, nightmare: 0x6b4a55 };
    const AMBIENT = { // cor, quantidade por segundo, velocidade vertical, tamanho, brilha?
        canyon: [0xf4c98a, 25, 0.3, 0.35, false], coast: [0xffffff, 18, 0.6, 0.3, false],
        nebula: [0x7df9ff, 35, 0.2, 0.45, true], nightmare: [0xff7a2a, 40, 2.5, 0.45, true]
    };
    const wasAirborne = new WeakMap();
    const origin = new THREE.Vector3(), velocity = new THREE.Vector3(), eye = new THREE.Vector3();
    const tint = new THREE.Color();
    let soft = null, glow = null;

    function createSystem(scene, max, blending) {
        const geometry = new THREE.BufferGeometry();
        const attribute = (name, itemSize) => {
            const a = new THREE.BufferAttribute(new Float32Array(max * itemSize), itemSize);
            a.setUsage(THREE.DynamicDrawUsage);
            geometry.setAttribute(name, a);
            return a;
        };
        const position = attribute('position', 3), color = attribute('tint', 3);
        const size = attribute('size', 1), alpha = attribute('alpha', 1);
        const material = new THREE.ShaderMaterial({
            uniforms: { scale: { value: 500 } },
            vertexShader: `
                attribute vec3 tint;
                attribute float size, alpha;
                uniform float scale;
                varying vec3 vColor;
                varying float vAlpha;
                void main() {
                    vec4 mv = modelViewMatrix * vec4(position, 1.0);
                    vColor = tint;
                    vAlpha = alpha * smoothstep(1.0, 6.0, -mv.z); // some perto da câmera
                    gl_PointSize = min(size * scale / -mv.z, 128.0);
                    gl_Position = projectionMatrix * mv;
                }`,
            fragmentShader: `
                varying vec3 vColor;
                varying float vAlpha;
                void main() {
                    float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vAlpha;
                    if (a < 0.01) discard;
                    gl_FragColor = vec4(vColor, a);
                }`,
            transparent: true, depthWrite: false, blending
        });
        const points = new THREE.Points(geometry, material);
        points.frustumCulled = false;
        const buffer = new THREE.Vector2();
        points.onBeforeRender = renderer => {
            const target = renderer.getRenderTarget();
            const height = target ? target.height : renderer.getDrawingBufferSize(buffer).y;
            material.uniforms.scale.value = height * 0.8;
            material.uniformsNeedUpdate = true;
        };
        scene.add(points);

        const list = Array.from({ length: max }, () => ({ life: 0, v: new THREE.Vector3() }));
        let next = 0;
        return {
            emit(at, v, hex, scale, life, opacity, gravity, grow) {
                const p = list[next];
                position.setXYZ(next, at.x, at.y, at.z);
                tint.setHex(hex);
                color.setXYZ(next, tint.r, tint.g, tint.b);
                p.v.copy(v);
                Object.assign(p, { life, total: life, size: scale, opacity, gravity, grow });
                next = (next + 1) % max;
            },
            step(dt) {
                list.forEach((p, i) => {
                    p.life = Math.max(0, p.life - dt);
                    if (!p.life) { alpha.setX(i, 0); return; }
                    p.v.y -= p.gravity * dt;
                    position.setXYZ(i, position.getX(i) + p.v.x * dt, position.getY(i) + p.v.y * dt,
                        position.getZ(i) + p.v.z * dt);
                    const t = 1 - p.life / p.total;
                    size.setX(i, p.size * (1 + p.grow * t));
                    alpha.setX(i, p.opacity * Math.min(1, t * 8) * (1 - t));
                });
                position.needsUpdate = color.needsUpdate = size.needsUpdate = alpha.needsUpdate = true;
            },
            points
        };
    }

    const rand = range => (Math.random() - 0.5) * range;
    // transforma um ponto local do carro (frente = +Z) para o mundo
    const local = (car, x, y, z) => origin.set(x, y, z).applyMatrix4(car.mesh.group.matrixWorld);
    // quantidade a emitir neste quadro, mesmo quando é uma fração
    const amount = (rate, dt) => Math.floor(rate * dt * FX.value('particles') + Math.random());

    function emitCar(car, dt, id) {
        car.mesh.group.updateMatrixWorld();
        const speed = Math.min(1, Math.abs(car.speed) / car.maxSpeed || 0);
        const landed = wasAirborne.get(car) && !car.airborne;
        wasAirborne.set(car, car.airborne);
        if (landed) {
            for (let i = 0; i < 30 * FX.value('particles'); i++) {
                velocity.set(rand(16), Math.random() * 4, rand(16));
                soft.emit(local(car, rand(3), 0.3, rand(4)), velocity, DUST[id], 1.6, 0.9, 0.7, 4, 2);
            }
        }
        if (car.airborne || speed < 0.15) return;
        const turning = Math.abs(car.steering) > 0.5 && speed > 0.55;
        for (const side of [-1.2, 1.2]) {
            for (let i = amount(turning ? 35 : speed * 18, dt); i > 0; i--) {
                velocity.set(rand(3), 0.8 + Math.random() * 1.5, rand(3));
                soft.emit(local(car, side, 0.3, -2.1), velocity, turning ? 0xd8d8de : DUST[id],
                    turning ? 1.4 : 1, 0.8, turning ? 0.45 : 0.35, -0.5, 2.5);
            }
        }
        if (car.isNitro) {
            for (let i = amount(90, dt); i > 0; i--) {
                velocity.set(rand(5), rand(5), -14 - Math.random() * 10)
                    .transformDirection(car.mesh.group.matrixWorld).multiplyScalar(16);
                glow.emit(local(car, rand(1.4), 0.8 + rand(0.3), -2.7), velocity,
                    Math.random() < 0.6 ? 0x38bdf8 : 0xfbbf24, 0.5, 0.35, 1, 6, -0.5);
            }
        }
    }

    return {
        update(dt, scene, camera, cars, id, quality) {
            if (!soft) {
                soft = createSystem(scene, 700, THREE.NormalBlending);
                glow = createSystem(scene, 600, THREE.AdditiveBlending);
            }
            soft.points.visible = glow.points.visible = quality !== 'low';
            if (quality === 'low') return;
            cars.forEach(car => emitCar(car, dt, id));

            const [hex, rate, rise, size, bright] = AMBIENT[id] || AMBIENT.canyon;
            camera.getWorldPosition(eye);
            for (let i = amount(rate, dt); i > 0; i--) {
                origin.set(eye.x + rand(90), eye.y + rand(24) - 4, eye.z + rand(90));
                velocity.set(rand(2), rise + rand(0.6), rand(2));
                (bright ? glow : soft).emit(origin, velocity, hex, size, 4, 0.7, 0, 0);
            }
            soft.step(dt);
            glow.step(dt);
        }
    };
})();
