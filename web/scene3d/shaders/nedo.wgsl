// Eos v4 cold start. The layer weights are transposed at upload so
// adjacent lanes fetch adjacent coefficients for each input channel.
struct Plan {
    count: u32, h: u32, edges: u32, limit: f32,
    encoder: u32, layer: u32, direction: u32, scale: u32,
}
@group(0) @binding(0) var<uniform> cfg: Plan;
@group(0) @binding(1) var<storage, read> w: array<f32>;
@group(0) @binding(2) var<storage, read> csr: array<u32>;
@group(0) @binding(3) var<storage, read_write> gradient: array<f32>;
@group(0) @binding(4) var<storage, read_write> src: array<f32>;
@group(0) @binding(5) var<storage, read_write> dst: array<f32>;
@group(0) @binding(6) var<storage, read_write> aux: array<f32>;
@group(0) @binding(7) var<storage, read_write> stepXYZ: array<f32>;

var<workgroup> x: array<f32,384>;
var<workgroup> hidden: array<f32,384>;
var<workgroup> sums: array<f32,128>;

fn total(lane: u32, term: f32) -> f32 {
    sums[lane] = term;
    workgroupBarrier();
    for (var span = 64u; span > 0u; span >>= 1u) {
        if (lane < span) { sums[lane] += sums[lane + span]; }
        workgroupBarrier();
    }
    let ans = sums[0];
    workgroupBarrier();
    return ans;
}

@compute @workgroup_size(128)
fn norm(@builtin(local_invocation_index) lane: u32) {
    var t = 0.0;
    for (var i = lane; i < 3u * cfg.count; i += 128u) {
        t += gradient[i] * gradient[i];
    }
    let rms = sqrt(total(lane, t) / f32(3u * cfg.count));
    if (lane == 0u) { aux[0] = rms + 1e-8; }
}

// Every normalized layer begins with gain and shift, followed by the
// two affine maps. x is populated cooperatively by the entry point.
fn normalizeInput(lane: u32, base: u32, n: u32) {
    workgroupBarrier();
    var t = 0.0;
    for (var i = lane; i < n; i += 128u) { t += x[i]; }
    let mean = total(lane, t) / f32(n);
    t = 0.0;
    for (var i = lane; i < n; i += 128u) {
        let d = x[i] - mean;
        t += d*d;
    }
    let inv = inverseSqrt(total(lane, t)/f32(n) + 1e-5);
    for (var i = lane; i < n; i += 128u) {
        x[i] = (x[i]-mean)*inv*w[base+i] + w[base+n+i];
    }
}

fn activate(lane: u32, base: u32, n: u32, width: u32) -> u32 {
    workgroupBarrier();
    let bias = base + n * width;
    for (var j = lane; j < width; j += 128u) {
        var v = w[bias+j];
        for (var k = 0u; k < n; k++) {
            v = fma(x[k], w[base+k*width+j], v);
        }
        hidden[j] = 0.5*v*(1.0 + tanh(0.79788456*(v+0.044715*v*v*v)));
    }
    workgroupBarrier();
    return bias + width;
}

fn linear(base: u32, col: u32, n: u32, width: u32) -> f32 {
    var v = w[base+n*width+col];
    for (var k = 0u; k < n; k++) {
        v = fma(hidden[k], w[base+k*width+col], v);
    }
    return v;
}

@compute @workgroup_size(128)
fn encode(@builtin(workgroup_id) id: vec3u, @builtin(local_invocation_index) lane: u32) {
    // The 24 history entries and centered log diagonal are zero.
    if (lane < 3u) {
        let v = gradient[3u*id.x+lane]/aux[0];
        x[lane] = v;
        x[27u+lane] = v;
    }
    let mat = activate(lane, cfg.encoder, 31u, cfg.h);
    if (lane < cfg.h) {
        src[id.x*cfg.h+lane] = linear(mat, lane, cfg.h, cfg.h);
    }
}

@compute @workgroup_size(128)
fn pool(@builtin(local_invocation_index) lane: u32) {
    if (lane < cfg.h) {
        var t = 0.0;
        for (var i = 0u; i < cfg.count; i++) { t += src[i*cfg.h+lane]; }
        aux[1u+lane] = t / f32(cfg.count);
    }
}

@compute @workgroup_size(128)
fn aggregate(@builtin(workgroup_id) id: vec3u, @builtin(local_invocation_index) lane: u32) {
    let i = id.x;
    let h = cfg.h;
    if (lane < h) {
        let center = src[i*h+lane];
        let first = csr[i];
        let end = csr[i+1u];
        var mean = center;
        if (end > first) {
            var sum = 0.0;
            for (var j = first; j < end; j++) {
                let node = csr[cfg.count + 1u + j];
                sum += src[node*h + lane];
            }
            mean = sum/f32(end-first);
        }
        x[lane] = mean;
        x[h+lane] = center-mean;
        x[2u*h+lane] = aux[1u+lane];
    }
    normalizeInput(lane, cfg.layer, 3u*h);
    let mat = activate(lane, cfg.layer+6u*h, 3u*h, 4u*h);
    if (lane < h) {
        dst[i*h+lane] = src[i*h+lane] + linear(mat, lane, 4u*h, h);
    }
}

@compute @workgroup_size(128)
fn heads(@builtin(workgroup_id) id: vec3u, @builtin(local_invocation_index) lane: u32) {
    let h = cfg.h;
    let global = id.x == cfg.count;
    let base = select(cfg.direction, cfg.scale, global);
    if (lane < h) {
        if (global) { x[lane] = aux[lane+1u]; }
        else { x[lane] = src[id.x*h+lane]; }
    }
    normalizeInput(lane, base, h);
    let mat = activate(lane, base+2u*h, h, h);
    let width = select(5u, 1u, global);
    if (lane < width) {
        aux[1u+h+5u*id.x+lane] = linear(mat, lane, h, width);
    }
}

@compute @workgroup_size(128)
fn applyStep(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    if (i >= cfg.count) { return; }
    let base = 1u+cfg.h;
    let d = base+5u*i;
    let scale = 0.25*exp(clamp(aux[base+5u*cfg.count], -0.5, 0.5));
    let local = scale*aux[0]*exp(clamp(aux[d+3u], -cfg.limit, cfg.limit));
    let alpha = 0.5/(1.0+exp(-clamp(aux[d+4u], -12.0, 12.0)));
    let pin = csr[cfg.count+1u+cfg.edges+i] != 0u || aux[0] == 1e-8;
    for (var j = 0u; j < 3u; j++) {
        let k = 3u*i+j;
        stepXYZ[k] = select(local*aux[d+j]-alpha*gradient[k], 0.0, pin);
    }
}
