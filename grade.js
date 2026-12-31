// Color grade: contraste, saturação, tom por pista e vinheta sobre a imagem pronta.
const Grade = (() => {
    const LOOKS = { // tom das sombras, tom das luzes, saturação, contraste
        canyon: [[0.96, 0.98, 1.06], [1.08, 1.0, 0.9], 1.12, 1.08],
        coast: [[0.94, 1.02, 1.08], [1.05, 1.02, 0.94], 1.18, 1.05],
        nebula: [[1.02, 0.92, 1.14], [0.95, 1.04, 1.1], 1.2, 1.1],
        nightmare: [[0.94, 0.9, 1.08], [1.12, 0.96, 0.86], 0.95, 1.16]
    };
    const size = new THREE.Vector2(), origin = new THREE.Vector2();
    const uniforms = {
        map: { value: null }, amount: { value: 1 }, saturation: { value: 1 }, contrast: { value: 1 },
        shadows: { value: new THREE.Vector3() }, lights: { value: new THREE.Vector3() }
    };
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `
            uniform sampler2D map;
            uniform float amount, saturation, contrast;
            uniform vec3 shadows, lights;
            varying vec2 vUv;
            void main() {
                vec3 base = texture2D(map, vUv).rgb;
                float luma = dot(base, vec3(0.299, 0.587, 0.114));
                vec3 c = mix(vec3(luma), base, saturation);
                c = (c - 0.5) * contrast + 0.5;
                c *= mix(shadows, lights, smoothstep(0.1, 0.8, luma));
                c *= 1.0 - 0.35 * smoothstep(0.35, 0.8, length(vUv - 0.5)); // vinheta
                gl_FragColor = vec4(clamp(mix(base, c, amount), 0.0, 1.0), 1.0);
            }`
    }));
    quad.frustumCulled = false;
    scene.add(quad);
    let frame = null;

    return {
        render(renderer, id) {
            if (!FX.on('grade')) return;
            renderer.getDrawingBufferSize(size);
            if (!frame || frame.image.width !== size.x || frame.image.height !== size.y) {
                if (frame) frame.dispose();
                frame = new THREE.DataTexture(null, size.x, size.y, THREE.RGBFormat);
                frame.minFilter = frame.magFilter = THREE.LinearFilter;
                frame.generateMipmaps = false;
                frame.needsUpdate = true;
                renderer.initTexture(frame);
            }
            renderer.copyFramebufferToTexture(origin, frame);
            const [shadows, lights, saturation, contrast] = LOOKS[id] || LOOKS.canyon;
            uniforms.map.value = frame;
            uniforms.amount.value = FX.value('grade');
            uniforms.shadows.value.fromArray(shadows);
            uniforms.lights.value.fromArray(lights);
            uniforms.saturation.value = saturation;
            uniforms.contrast.value = contrast;
            const autoClear = renderer.autoClear;
            renderer.autoClear = false;
            renderer.render(scene, camera);
            renderer.autoClear = autoClear;
        }
    };
})();
