"""Wraps models/shtihon.glb as models/shtihon.js, the file the game loads: python pack.py"""
import base64, os
D=os.path.dirname(os.path.abspath(__file__))+'/../models/shtihon.'
open(D+'js','w').write('export default "'+base64.b64encode(open(D+'glb','rb').read()).decode()+'";\n')
