import {Router} from 'express';
import bcrypt from 'bcryptjs';
import {body,validationResult} from 'express-validator';
import {pool} from '../config/db.js';
import {requireAuth} from '../middleware/auth.js';
import {logActivity} from '../utils.js';
const router=Router();router.use(requireAuth);
const valid=(req,res,next)=>{const e=validationResult(req);if(!e.isEmpty())return res.status(422).json({message:e.array()[0].msg});next();};
router.put('/profile',body('name').trim().isLength({min:2,max:100}),valid,async(req,res,next)=>{try{
 await pool.execute('UPDATE users SET name=? WHERE id=?',[req.body.name,req.user.id]);await logActivity(pool,req.user.id,'Profile updated','Updated display name');res.json({message:'Profile updated.',name:req.body.name});
}catch(e){next(e);}});
router.put('/password',body('currentPassword').notEmpty(),body('newPassword').isLength({min:8}),valid,async(req,res,next)=>{try{
 const [rows]=await pool.execute('SELECT password_hash FROM users WHERE id=?',[req.user.id]);
 if(!await bcrypt.compare(req.body.currentPassword,rows[0].password_hash))return res.status(400).json({message:'Current password is incorrect.'});
 await pool.execute('UPDATE users SET password_hash=? WHERE id=?',[await bcrypt.hash(req.body.newPassword,12),req.user.id]);await logActivity(pool,req.user.id,'Password changed','Account password changed');res.json({message:'Password changed. Sign in again if needed.'});
}catch(e){next(e);}});
export default router;
