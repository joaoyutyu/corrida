// Motion blur de velocidade: borra as bordas na direção do movimento, mantendo o carro nítido.
const MotionBlur = (() => {
    const AMOUNT = 0.035; // comprimento máximo do rastro (fração da tela)
    const size = new THREE.Vector2(), origin = new THREE.Vector2(), focus = new THREE.Vector3();
    let frame = null, material, quadScene, quadCamera, strength = 0, last = 0;

    function create() {
        material = new THREE.ShaderMaterial({
            uniforms: { map: { value: null }, center: { value: new THREE.Vector2(0.5, 0.45) }, strength: { value: 0 } },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `
                uniform sampler2D map;
                uniform vec2 center;
                uniform float strength;
                varying vec2 vUv;
                void main() {
                    vec2 dir = vUv - center;
                    // nítido em volta do carro, borrado nas bordas
                    float mask = smoothstep(0.12, 0.55, length(dir * vec2(1.0, 1.3)));
                    vec2 stepUv = dir * strength * mask / 10.0;
                    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
                    vec3 sum = vec3(0.0);
                    for (int i = 0; i < 10; i++) sum += texture2D(map, vUv - stepUv * (float(i) + jitter)).rgb;
                    gl_FragColor = vec4(sum / 10.0, 1.0);
                }`,
            depthTest: false, depthWrite: false
        });
        const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
        quad.frustumCulled = false;
        quadScene = new THREE.Scene();
        quadScene.add(quad);
        quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }

    function resize(renderer) {
        renderer.getDrawingBufferSize(size);
        if (frame && frame.image.width === size.x && frame.image.height === size.y) return;
        if (frame) frame.dispose();
        const alpha = renderer.getContext().getContextAttributes().alpha;
        frame = new THREE.DataTexture(null, size.x, size.y, alpha ? THREE.RGBAFormat : THREE.RGBFormat);
        frame.minFilter = frame.magFilter = THREE.LinearFilter;
        frame.generateMipmaps = false;
        frame.needsUpdate = true;
        renderer.initTexture(frame);
    }

    return {
        render(renderer, camera, car, active, quality) {
            const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            const speed = active && car ? Math.min(1.3, Math.abs(car.speed) / car.maxSpeed || 0) : 0;
            // começa acima de 35% da velocidade máxima; o nitro reforça
            const goal = Math.max(0, speed - 0.35) / 0.65 * (car && car.isNitro ? 1.5 : 1);
            strength += (goal - strength) * (1 - Math.exp(-6 * dt));
            if (quality === 'low' || !active || strength < 0.02) return;

            if (!material) create();
            resize(renderer);
            renderer.copyFramebufferToTexture(origin, frame);

            focus.setFromMatrixPosition(car.mesh.group.matrixWorld).project(camera);
            material.uniforms.center.value.set(focus.x * 0.5 + 0.5, focus.y * 0.5 + 0.5).clampScalar(0.25, 0.75);
            material.uniforms.map.value = frame;
            material.uniforms.strength.value = strength * AMOUNT * FX.value('blur');
            const autoClear = renderer.autoClear;
            renderer.autoClear = false;
            renderer.render(quadScene, quadCamera);
            renderer.autoClear = autoClear;
        }
    };
})();
