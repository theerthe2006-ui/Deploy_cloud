import {Router} from 'express';
import {body,validationResult} from 'express-validator';
import {pool} from '../config/db.js';
import {requireAuth} from '../middleware/auth.js';
import {pageParams,logActivity} from '../utils.js';
const router=Router(); router.use(requireAuth);
const valid=(req,res,next)=>{const e=validationResult(req);if(!e.isEmpty())return res.status(422).json({message:e.array()[0].msg});next();};
router.get('/',async(req,res,next)=>{try{
 const {page,limit,offset}=pageParams(req.query); const q=`%${String(req.query.search||'').slice(0,100)}%`;
 const status=req.query.status||'';
 const where=["(p.name LIKE ? OR COALESCE(p.description,'') LIKE ?)"]; const args=[q,q];
 if(['active','paused','archived'].includes(status)){where.push('p.status=?');args.push(status);}
 if(req.user.role!=='admin'){where.push('p.owner_id=?');args.push(req.user.id);}
 const clause=where.join(' AND ');
 const [count]=await pool.execute(`SELECT COUNT(*) total FROM projects p WHERE ${clause}`,args);
 const sort=['name','created_at','status'].includes(req.query.sort)?req.query.sort:'created_at';
 const direction=req.query.order==='asc'?'ASC':'DESC';
 const [rows]=await pool.execute(`SELECT p.*,u.name owner_name FROM projects p JOIN users u ON u.id=p.owner_id WHERE ${clause} ORDER BY p.${sort} ${direction} LIMIT ? OFFSET ?`,[...args,limit,offset]);
 res.json({items:rows,pagination:{page,limit,total:count[0].total,pages:Math.ceil(count[0].total/limit)}});
}catch(e){next(e);}});
router.post('/',body('name').trim().isLength({min:3,max:140}),body('environment').optional().isIn(['development','staging','production']),valid,async(req,res,next)=>{try{
 const {name,repository_url,description,environment='development'}=req.body;
 const [r]=await pool.execute('INSERT INTO projects(owner_id,name,repository_url,description,environment) VALUES(?,?,?,?,?)',[req.user.id,name,repository_url||null,description||null,environment]);
 await logActivity(pool,req.user.id,'Project created',`Created project ${name}`);
 const [rows]=await pool.execute('SELECT * FROM projects WHERE id=?',[r.insertId]);res.status(201).json({project:rows[0]});
}catch(e){next(e);}});
router.get('/:id',async(req,res,next)=>{try{
 const [rows]=await pool.execute('SELECT * FROM projects WHERE id=? AND (owner_id=? OR ?="admin")',[req.params.id,req.user.id,req.user.role]);
 if(!rows.length)return res.status(404).json({message:'Project not found.'});res.json({project:rows[0]});
}catch(e){next(e);}});
router.put('/:id',body('name').optional().trim().isLength({min:3,max:140}),body('environment').optional().isIn(['development','staging','production']),body('status').optional().isIn(['active','paused','archived']),valid,async(req,res,next)=>{try{
 const fields=['name','repository_url','description','environment','status'];const nullable=new Set(['repository_url','description']);const sets=[],vals=[];
 for(const f of fields)if(req.body[f]!==undefined){sets.push(`${f}=?`);vals.push(nullable.has(f)?(req.body[f]||null):req.body[f]);}
 if(!sets.length)return res.status(400).json({message:'No valid fields supplied.'});
 vals.push(req.params.id);let owner='';if(req.user.role!=='admin'){owner=' AND owner_id=?';vals.push(req.user.id);}
 const [r]=await pool.execute(`UPDATE projects SET ${sets.join(',')} WHERE id=?${owner}`,vals);
 if(!r.affectedRows)return res.status(404).json({message:'Project not found.'});
 await logActivity(pool,req.user.id,'Project updated',`Updated project #${req.params.id}`);
 const [rows]=await pool.execute('SELECT * FROM projects WHERE id=?',[req.params.id]);res.json({project:rows[0]});
}catch(e){next(e);}});
router.delete('/:id',async(req,res,next)=>{try{
 const [r]=await pool.execute(`DELETE FROM projects WHERE id=?${req.user.role==='admin'?'':' AND owner_id=?'}`,req.user.role==='admin'?[req.params.id]:[req.params.id,req.user.id]);
 if(!r.affectedRows)return res.status(404).json({message:'Project not found.'});
 await logActivity(pool,req.user.id,'Project deleted',`Deleted project #${req.params.id}`);res.json({message:'Project deleted.'});
}catch(e){next(e);}});
export default router;
