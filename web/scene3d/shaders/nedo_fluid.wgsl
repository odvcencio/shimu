// Periodic MAC grid. One vec4 per cell stores the three positive
// face velocities. W is reserved. The pressure solve starts at zero.
struct Config { side: u32, dt: f32, correction: u32, pad: u32 }
@group(0) @binding(0) var<uniform> cfg: Config;
@group(0) @binding(1) var<storage, read_write> velocity: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> flow: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> rhs: array<f32>;
@group(0) @binding(4) var<storage, read_write> p: array<f32>;
@group(0) @binding(5) var<storage, read_write> q: array<f32>;
@group(0) @binding(6) var<storage, read_write> gradient: array<f32>;
@group(0) @binding(7) var<storage, read_write> prediction: array<f32>;

const X = vec3u(1,0,0);
const Y = vec3u(0,1,0);
const Z = vec3u(0,0,1);

fn index(at: vec3u, side: u32) -> u32 {
    let t = at & vec3u(side - 1u);
    return t.x + side * (t.y + side * t.z);
}

fn cell(i: u32, side: u32) -> vec3u {
    return vec3u(i%side, (i/side)%side, i/(side*side));
}

fn ix(at: vec3u) -> u32 { return index(at, cfg.side); }

fn sampleAt(pos: vec3f, component: u32, coarse: bool) -> f32 {
    let a = vec3u(vec3i(floor(pos)));
    let t = fract(pos);
    var sum = 0.0;
    for (var k = 0u; k < 8u; k++) {
        let o = vec3u(k&1u, (k>>1u)&1u, k>>2u);
        let b = select(1.0-t, t, o == vec3u(1));
        var value = 0.0;
        if (coarse) {
            value = prediction[3u*index(a+o,cfg.side/4u)];
        } else {
            value = velocity[ix(a+o)][component];
        }
        sum += value*b.x*b.y*b.z;
    }
    return sum;
}

@compute @workgroup_size(128)
fn advect(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    let a = cell(i,cfg.side);
    var v = velocity[i];
    if (cfg.dt > 0.0) {
        for (var j = 0u; j < 3u; j++) {
            var right = a;
            right[j]++;
            var speed = velocity[i].xyz;
            for (var k = 0u; k < 3u; k++) {
                if (j != k) {
                    var shift = vec3u(0);
                    shift[k] = 1u;
                    speed[k] = 0.25*(speed[k]+velocity[ix(right)][k]+velocity[ix(a-shift)][k]+velocity[ix(right-shift)][k]);
                }
            }
            v[j] = sampleAt(vec3f(a)-cfg.dt*speed,j,false);
        }
    }
    flow[i] = vec4f(v.xyz,0.0);
    p[i] = 0.0;
}

@compute @workgroup_size(128)
fn divergence(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    let a = cell(i,cfg.side);
    let v = flow[i].xyz - vec3f(flow[ix(a-X)].x,flow[ix(a-Y)].y,flow[ix(a-Z)].z);
    rhs[i] = v.x+v.y+v.z;
}

fn residual(a: vec3u) -> f32 {
    return rhs[ix(a)]+6.0*p[ix(a)]-p[ix(a-X)]-p[ix(a+X)]-p[ix(a-Y)]-p[ix(a+Y)]-p[ix(a-Z)]-p[ix(a+Z)];
}

@compute @workgroup_size(128)
fn jacobi(@builtin(global_invocation_id) id: vec3u) {
    q[id.x] = p[id.x] - residual(cell(id.x,cfg.side))*(0.8/6.0);
}

var<workgroup> reduction: array<vec2f,256>;
fn sum(lane: u32, n: u32, v: vec2f) -> vec2f {
    reduction[lane] = v;
    workgroupBarrier();
    for (var offset = n/2u; offset > 0u; offset >>= 1u) {
        if (lane < offset) { reduction[lane] += reduction[lane+offset]; }
        workgroupBarrier();
    }
    return reduction[0];
}

// One 4x4x4 block per graph node. The nonlearned coarse control uses
// the same restriction, interpolation and full-resolution line search.
@compute @workgroup_size(64)
fn restrictGrid(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) lane: u32) {
    let at = 4u*cell(group.x,cfg.side/4u)+cell(lane,4u);
    let r = sum(lane,64u,vec2f(residual(at),0)).x / 384.0;
    if (lane == 0u) {
        let i = 3u*group.x;
        gradient[i] = r;
        gradient[i+1u] = 0;
        gradient[i+2u] = 0;
        if (cfg.correction == 1u) { prediction[i] = r; }
    }
}

@compute @workgroup_size(128)
fn prolong(@builtin(global_invocation_id) id: vec3u) {
    let at = (vec3f(cell(id.x,cfg.side))+0.5)*0.25-0.5;
    q[id.x] = sampleAt(at,0u,true);
}

@compute @workgroup_size(256)
fn fit(@builtin(local_invocation_index) lane: u32) {
    var terms = vec2f(0);
    for (var i = lane; i < cfg.side*cfg.side*cfg.side; i += 256u) {
        let a = cell(i,cfg.side);
        let lap = 6.0*q[i]-q[ix(a-X)]-q[ix(a+X)]-q[ix(a-Y)]-q[ix(a+Y)]-q[ix(a-Z)]-q[ix(a+Z)];
        terms += vec2f(residual(a),lap)*lap;
    }
    let pair = sum(lane,256u,terms);
    if (lane == 0u) {
        // This minimizes squared divergence over all multiples of q.
        var rate = 0.0;
        if (pair.y > 1e-20) { rate = -pair.x/pair.y; }
        gradient[0] = rate;
    }
}

@compute @workgroup_size(128)
fn project(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    let a = cell(i,cfg.side);
    let x = ix(a+X);
    let y = ix(a+Y);
    let z = ix(a+Z);
    var delta = vec3f(p[x],p[y],p[z])-p[i];
    if (cfg.correction != 0u) {
        delta += gradient[0]*(vec3f(q[x],q[y],q[z])-q[i]);
    }
    flow[i] = vec4f(flow[i].xyz-delta,0);
}
