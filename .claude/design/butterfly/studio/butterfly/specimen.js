// Printed wing forms, not invented species identifications. The middle plate is
// reserved for the real, animated specimen.
function entomologyPage(){
  const c=document.createElement('canvas');c.width=900;c.height=1050
  const g=c.getContext('2d')
  g.strokeStyle='#67554a';g.fillStyle='#67554a';g.lineCap='round';g.lineJoin='round'
  g.textAlign='center'
  g.font='42px Georgia';g.fillText('LEPIDOPTERA',450,88)
  g.font='23px Georgia';g.fillStyle='#887666';g.fillText('Wing forms  •  Plate IV',450,120)
  g.strokeStyle='#92785e';g.lineWidth=1.5;g.beginPath();g.moveTo(100,148);g.lineTo(800,148);g.stroke()
  const shapes=[
    'M 0 0 C 26 -41 61 -70 92 -64 C 108 -57 97 -22 76 -6 C 103 11 67 34 68 51 L 64 68 L 53 51 C 22 58 8 26 0 0 Z',
    'M 0 0 C 26 -38 85 -56 99 -35 C 109 -15 85 -1 64 4 C 83 21 65 54 35 49 C 14 46 3 19 0 0 Z',
    'M 0 0 C 21 -40 84 -67 101 -53 C 113 -20 98 0 62 8 C 93 23 84 54 52 51 C 19 47 5 15 0 0 Z',
    'M 0 0 C 10 -25 45 -68 82 -73 C 100 -61 88 -21 48 2 C 79 11 68 42 39 44 C 14 34 4 22 0 0 Z'
  ]
  function diagram(x,y,i,tag){
    g.save();g.translate(x,y);g.scale(1.05,1.05)
    const shape=new Path2D(shapes[i])
    for(const side of [-1,1]){
      g.save();g.scale(side,1)
      g.fillStyle=['#b1aa91','#c2b9a2','#aca29a','#c3b9a3'][i];g.globalAlpha=.72;g.fill(shape)
      g.strokeStyle='#766552';g.lineWidth=1.4;g.globalAlpha=.96;g.stroke(shape)
      g.save();g.clip(shape)
      for(let j=0;j<7;j++){g.beginPath();g.moveTo(5,1);g.quadraticCurveTo(28,-17+j*5,98,-54+j*16);g.lineWidth=1.05;g.globalAlpha=.72;g.stroke()}
      g.restore()
      g.beginPath();g.moveTo(0,-8);g.quadraticCurveTo(4,-22,14,-28);g.lineWidth=1.9;g.stroke()
      g.restore()
    }
    g.fillStyle='#66584c';g.beginPath();g.ellipse(0,6,3,22,0,0,Math.PI*2);g.fill();g.restore()
    g.font='20px Georgia';g.fillStyle='#756656';g.fillText(tag,x,y+88)
  }
  diagram(238,273,0,'I');diagram(662,273,1,'II')
  // Label the central specimen just below its landing area.
  g.font='italic 29px Georgia';g.fillStyle='#58493f';g.fillText('Red butterfly',450,667)
  g.font='19px Georgia';g.fillStyle='#857461';g.fillText('III  •  Wing study',450,696)
  diagram(238,835,2,'IV');diagram(662,835,3,'V')
  g.strokeStyle='#a18b71';g.lineWidth=1.1;g.beginPath();g.moveTo(100,960);g.lineTo(800,960);g.stroke()
  g.font='19px Georgia';g.fillText('32',450,1001)
  return c
}
