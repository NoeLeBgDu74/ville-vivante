import * as M from '../js/map.js';
console.log({n:M.nodes.length,e:M.edges.length,lanes:M.lanes.length,minLen:Math.min(...M.lanes.map(l=>l.len)),conns:M.conns.length,minV:Math.min(...M.conns.map(c=>c.vmax)),deg:M.nodes.map(n=>n.deg).join(''),lights:M.nodes.filter(n=>n.light).length,bat:M.buildings.length,parked:M.parked.length,haz:M.hazards.length,obs:M.obstacles.length,lamps:M.lamps.length,trees:M.trees.length,maxT:Math.max(...M.nodes.map(n=>n.rad))});
console.log('right turn check',M.conns.filter(c=>c.turn).slice(0,3).map(c=>[c.turn,c.len.toFixed(1),c.vmax.toFixed(1)]));
